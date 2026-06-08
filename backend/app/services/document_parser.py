import mammoth
from bs4 import BeautifulSoup
from typing import List, Dict, Any
import os

def parse_docx(file_path: str) -> Dict[str, Any]:
    """
    Parses a Word document using Mammoth and returns:
    1. HTML for frontend (with injected paragraph IDs)
    2. Plain text for LLM (with associated IDs)
    3. Structural mapping
    """
    if not os.path.exists(file_path):
        raise FileNotFoundError(f"File not found: {file_path}")
    
    with open(file_path, "rb") as docx_file:
        # 1. Convert to HTML
        html_result = mammoth.convert_to_html(docx_file)
        html_content = html_result.value
        
        # 2. Convert to Text for LLM (Mammoth's text conversion is simple and clean)
        # We'll use a separate call to ensure we get pure text
        docx_file.seek(0)
        text_result = mammoth.extract_raw_text(docx_file)
        raw_text = text_result.value

    # 3. Post-process HTML to inject IDs for "One-to-One" mapping
    soup = BeautifulSoup(html_content, 'html.parser')
    
    # We'll tag <p>, <tr> (tables), and maybe <li> elements
    elements_to_tag = soup.find_all(['p', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'])
    
    paragraphs_for_llm = []
    for i, el in enumerate(elements_to_tag):
        element_id = f"p_{i}"
        el['id'] = element_id
        el['class'] = el.get('class', []) + ['doc-element']
        
        text_content = el.get_text().strip()
        if text_content:
            paragraphs_for_llm.append({
                "id": element_id,
                "text": text_content,
                "type": el.name
            })

    return {
        "html": str(soup),
        "paragraphs": paragraphs_for_llm,
        "raw_text": raw_text
    }
