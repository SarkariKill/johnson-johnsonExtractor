import logging
import os
import re
import tempfile
import uuid
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse

from app.models.schemas import (
    DISTRIBUTED_BY,
    ErrorResponse,
    ExtractResponse,
    GenerateResponse,
    MissingField,
    ShipperData,
    ShipperDataInput,
)
from app.services.validation import get_missing_fields
from app.services.azure_storage import AzureUnavailableError, AzureUploadError, upload_pdf_to_blob
from app.services.database import DatabaseUnavailableError, MaterialNotFoundError, get_material_details
from app.services.extractor import ExtractionError, extract_formula_data, extract_storage_data
from app.services.pdf_generator import PDFGenerationError, fill_template
from app.core.config import settings

logger = logging.getLogger(__name__)

router = APIRouter()

TEMPLATE_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "..", "..", "templates", "shipper_template.pdf")

_generated_files: dict[str, str] = {}


def _validate_pdf(file: UploadFile) -> None:
    if file.content_type not in ("application/pdf", "application/octet-stream"):
        raise HTTPException(
            status_code=415,
            detail="Only PDF files are accepted",
        )
    if not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(
            status_code=415,
            detail="File must have a .pdf extension",
        )


def _sanitize_path_segment(value: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_\-]", "_", value)


@router.post("/shipper/extract", response_model=ExtractResponse)
async def extract_shipper_data(
    material_number: str = Form(...),
    formula_pdf: UploadFile = File(...),
    storage_pdf: UploadFile = File(...),
) -> ExtractResponse:
    if not material_number or not material_number.strip():
        raise HTTPException(status_code=400, detail="material_number is required")

    _validate_pdf(formula_pdf)
    _validate_pdf(storage_pdf)

    formula_bytes = await formula_pdf.read()
    storage_bytes = await storage_pdf.read()

    if len(formula_bytes) > settings.max_file_size_bytes:
        raise HTTPException(status_code=413, detail=f"formula_pdf exceeds {settings.max_file_size_mb}MB limit")
    if len(storage_bytes) > settings.max_file_size_bytes:
        raise HTTPException(status_code=413, detail=f"storage_pdf exceeds {settings.max_file_size_mb}MB limit")

    if len(formula_bytes) < 4 or formula_bytes[:4] != b"%PDF":
        raise HTTPException(status_code=415, detail="formula_pdf does not appear to be a valid PDF")
    if len(storage_bytes) < 4 or storage_bytes[:4] != b"%PDF":
        raise HTTPException(status_code=415, detail="storage_pdf does not appear to be a valid PDF")

    try:
        db_data = get_material_details(material_number.strip())
    except MaterialNotFoundError:
        raise HTTPException(status_code=404, detail=f"Material number '{material_number}' not found in database")
    except DatabaseUnavailableError as e:
        logger.error("Database unavailable: %s", str(e))
        raise HTTPException(status_code=503, detail="Database service is currently unavailable")
    except Exception as e:
        logger.error("Database error: %s", str(e))
        raise HTTPException(status_code=500, detail="An unexpected error occurred fetching material data")

    try:
        formula_data = extract_formula_data(formula_bytes)
    except ExtractionError as e:
        logger.error("Formula extraction failed: %s", str(e))
        raise HTTPException(status_code=422, detail="Failed to extract data from Master Formula PDF")
    except Exception as e:
        logger.error("Unexpected extraction error: %s", str(e))
        raise HTTPException(status_code=500, detail="An unexpected error occurred during formula extraction")

    try:
        storage_data = extract_storage_data(storage_bytes)
    except ExtractionError as e:
        logger.error("Storage extraction failed: %s", str(e))
        raise HTTPException(status_code=422, detail="Failed to extract data from Storage and Shipping PDF")
    except Exception as e:
        logger.error("Unexpected extraction error: %s", str(e))
        raise HTTPException(status_code=500, detail="An unexpected error occurred during storage extraction")

    combined = ShipperData(
        product_name=db_data.get("product_name", ""),
        gtin=db_data.get("gtin", ""),
        quantity=db_data.get("quantity_per_case", ""),
        inner_pack=db_data.get("inner_pack", ""),
        material_number=material_number.strip(),
        label_specification=db_data.get("label_specification_number", ""),
        storage_requirements=storage_data.get("storage_requirements") or None,
        batch_number=storage_data.get("batch_number") or None,
        expiration_date=storage_data.get("expiration_date") or None,
        active_ingredient=formula_data.get("active_ingredient") or None,
        distributed_by=DISTRIBUTED_BY,
    )

    raw_missing = get_missing_fields(combined.model_dump())
    missing = [MissingField(field=f, label=lbl) for f, lbl in raw_missing]

    if missing:
        logger.warning(
            "Extraction incomplete — %d field(s) need manual entry: %s",
            len(missing),
            [m.field for m in missing],
        )

    return ExtractResponse(success=True, data=combined, missing_fields=missing)


@router.post("/shipper/generate", response_model=GenerateResponse)
async def generate_shipper_label(input_data: ShipperDataInput) -> GenerateResponse:
    final_data = input_data.model_dump()
    final_data["distributed_by"] = DISTRIBUTED_BY

    document_id = str(uuid.uuid4())
    tmp_dir = tempfile.mkdtemp()
    output_path = os.path.join(tmp_dir, f"{document_id}.pdf")

    try:
        try:
            fill_template(final_data, TEMPLATE_PATH, output_path)
        except PDFGenerationError as e:
            logger.error("PDF generation failed: %s", str(e))
            raise HTTPException(status_code=422, detail="Failed to generate the shipper label PDF")
        except Exception as e:
            logger.error("Unexpected PDF error: %s", str(e))
            raise HTTPException(status_code=500, detail="An unexpected error occurred during PDF generation")

        mat = _sanitize_path_segment(input_data.material_number)
        batch = _sanitize_path_segment(input_data.batch_number)
        folder = settings.azure_blob_target_folder
        blob_name = f"{folder}/{mat}/{batch}/final_shipper.pdf"

        try:
            blob_path = upload_pdf_to_blob(output_path, blob_name)
        except AzureUnavailableError as e:
            logger.error("Azure unavailable: %s", str(e))
            raise HTTPException(status_code=503, detail="Azure Blob Storage is currently unavailable")
        except AzureUploadError as e:
            logger.error("Azure upload failed: %s", str(e))
            raise HTTPException(status_code=503, detail="Failed to upload the PDF to Azure Blob Storage")
        except Exception as e:
            logger.error("Unexpected Azure error: %s", str(e))
            raise HTTPException(status_code=500, detail="An unexpected error occurred during upload")

        _generated_files[document_id] = output_path

        download_url = f"/api/v1/shipper/download/{document_id}"

        return GenerateResponse(
            success=True,
            message="Shipper label generated successfully",
            document_id=document_id,
            file_name="final_shipper.pdf",
            blob_path=blob_path,
            download_url=download_url,
        )

    except HTTPException:
        import shutil
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise
    except Exception:
        import shutil
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise


@router.get("/shipper/download/{document_id}")
async def download_shipper_label(document_id: str) -> FileResponse:
    if not re.match(r"^[a-f0-9\-]{36}$", document_id):
        raise HTTPException(status_code=400, detail="Invalid document ID")

    file_path = _generated_files.get(document_id)
    if not file_path or not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Document not found or has expired")

    return FileResponse(
        path=file_path,
        media_type="application/pdf",
        filename="final_shipper.pdf",
        headers={"Content-Disposition": 'attachment; filename="final_shipper.pdf"'},
    )
