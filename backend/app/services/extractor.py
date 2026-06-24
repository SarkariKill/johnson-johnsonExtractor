"""
PDF extraction service — plug in your existing extraction functions here.

Replace the stub bodies with your real implementations.
"""
import logging
from typing import IO

logger = logging.getLogger(__name__)


class ExtractionError(Exception):
    pass


def extract_formula_data(formula_pdf: bytes | IO) -> dict:
    """
    Extract formula information from the Master Formula PDF.

    Replace this stub with your real implementation, for example:
        from your_extraction_module import extract_formula_data as _extract
        return _extract(formula_pdf)

    Expected return dict keys:
        active_ingredient
    """
    logger.info("Extracting formula data from PDF")

    # --- STUB IMPLEMENTATION — replace with your real PDF extraction ---
    return {
        "active_ingredient": "Acetaminophen 500mg",
    }
    # --- END STUB ---


def extract_storage_data(storage_pdf: bytes | IO) -> dict:
    """
    Extract storage and shipping information from the Storage and Shipping PDF.

    Replace this stub with your real implementation, for example:
        from your_extraction_module import extract_storage_data as _extract
        return _extract(storage_pdf)

    Expected return dict keys:
        storage_requirements, batch_number, expiration_date
    """
    logger.info("Extracting storage data from PDF")

    # --- STUB IMPLEMENTATION — replace with your real PDF extraction ---
    return {
        "storage_requirements": "Store at 20°C–25°C (68°F–77°F). Keep away from moisture.",
        "batch_number": "BT2024-001",
        "expiration_date": "12/2026",
    }
    # --- END STUB ---
