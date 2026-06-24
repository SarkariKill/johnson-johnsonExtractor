"""
Database service — plug in your existing get_material_details() function here.

The stub below returns sample data so the frontend works immediately.
Replace the body of get_material_details() with your real implementation.
"""
import logging

logger = logging.getLogger(__name__)


class MaterialNotFoundError(Exception):
    pass


class DatabaseUnavailableError(Exception):
    pass


def get_material_details(material_number: str) -> dict:
    """
    Fetch material details from the database.

    Replace this stub with your real implementation, for example:
        from your_db_module import get_material_details as _get
        return _get(material_number)

    Expected return dict keys:
        product_name, gtin, quantity_per_case, inner_pack, label_specification_number
    """
    logger.info("Fetching material details for %s", material_number)

    # --- STUB IMPLEMENTATION — replace with your real DB call ---
    SAMPLE_MATERIALS = {
        "12345": {
            "product_name": "Tylenol Extra Strength",
            "gtin": "00300450449304",
            "quantity_per_case": "24",
            "inner_pack": "6",
            "label_specification_number": "LS-2024-001",
        },
        "67890": {
            "product_name": "Neutrogena Hydro Boost",
            "gtin": "00070501101109",
            "quantity_per_case": "12",
            "inner_pack": "3",
            "label_specification_number": "LS-2024-002",
        },
    }

    if material_number not in SAMPLE_MATERIALS:
        # In production, replace with real DB lookup and raise MaterialNotFoundError if not found
        return {
            "product_name": f"Sample Product ({material_number})",
            "gtin": "00000000000000",
            "quantity_per_case": "12",
            "inner_pack": "4",
            "label_specification_number": "LS-2024-SAMPLE",
        }

    return SAMPLE_MATERIALS[material_number]
    # --- END STUB ---
