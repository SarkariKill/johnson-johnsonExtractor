"""
Azure Blob Storage service — plug in your existing upload_pdf_to_blob() here.

Replace the stub body with your real implementation.
"""
import logging
import os
from pathlib import Path

logger = logging.getLogger(__name__)


class AzureUploadError(Exception):
    pass


class AzureUnavailableError(Exception):
    pass


def upload_pdf_to_blob(output_path: str, blob_name: str) -> str:
    """
    Upload a generated PDF to Azure Blob Storage.

    Replace this stub with your real implementation, for example:
        from your_storage_module import upload_pdf_to_blob as _upload
        return _upload(output_path)

    Args:
        output_path: Local path of the PDF file to upload
        blob_name: Target blob name in the container (e.g. input/12345/BT001/final_shipper.pdf)

    Returns:
        The blob path (blob_name) on success
    """
    from app.core.config import settings

    if not os.path.exists(output_path):
        raise AzureUploadError(f"Local file not found: {output_path}")

    connection_string = settings.azure_storage_connection_string
    container_name = settings.azure_storage_container_name

    if not connection_string:
        # --- STUB: Azure not configured, return a fake blob path ---
        logger.warning(
            "AZURE_STORAGE_CONNECTION_STRING not set — skipping real upload (stub mode)"
        )
        return blob_name
        # --- END STUB ---

    # --- REAL IMPLEMENTATION — replace stub above once Azure is configured ---
    try:
        from azure.storage.blob import BlobServiceClient

        blob_service = BlobServiceClient.from_connection_string(connection_string)
        container_client = blob_service.get_container_client(container_name)

        try:
            container_client.create_container()
        except Exception:
            pass

        with open(output_path, "rb") as f:
            container_client.upload_blob(name=blob_name, data=f, overwrite=True)

        logger.info("Uploaded PDF to Azure blob: %s", blob_name)
        return blob_name

    except Exception as e:
        logger.error("Azure upload failed: %s", str(e))
        raise AzureUploadError(f"Azure upload failed: {str(e)}") from e
