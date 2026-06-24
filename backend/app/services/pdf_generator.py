"""
PDF generation service — plug in your existing fill_template() function here.

Replace the stub body with your real implementation.
"""
import logging
import os
from pathlib import Path

logger = logging.getLogger(__name__)


class PDFGenerationError(Exception):
    pass


def fill_template(final_data: dict, template_path: str, output_path: str) -> None:
    """
    Generate the shipper label PDF using the provided template.

    Replace this stub with your real implementation, for example:
        from your_pdf_module import fill_template as _fill
        _fill(final_data, template_path, output_path)

    Args:
        final_data: Dict containing all label fields including distributed_by
        template_path: Path to the PDF template file
        output_path: Destination path for the generated PDF
    """
    logger.info("Generating PDF at %s", output_path)

    # --- STUB IMPLEMENTATION — replace with your real template filler ---
    # This stub generates a simple PDF using reportlab so the download flow works.
    # When you have your real fill_template function, replace everything below.
    try:
        from reportlab.lib.pagesizes import letter
        from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
        from reportlab.lib.styles import getSampleStyleSheet
        from reportlab.lib.units import inch

        doc = SimpleDocTemplate(output_path, pagesize=letter)
        styles = getSampleStyleSheet()
        story = []

        story.append(Paragraph("SHIPPER LABEL", styles["Title"]))
        story.append(Spacer(1, 0.25 * inch))

        for key, value in final_data.items():
            label = key.replace("_", " ").title()
            story.append(Paragraph(f"<b>{label}:</b> {value}", styles["Normal"]))
            story.append(Spacer(1, 0.1 * inch))

        doc.build(story)
        logger.info("PDF generated successfully at %s", output_path)
    except Exception as e:
        logger.error("PDF generation failed: %s", str(e))
        raise PDFGenerationError(f"Failed to generate PDF: {str(e)}") from e
    # --- END STUB ---
