from app.services.document_parser import parse_docx
import os

# Try to find any .docx file in uploads or just print a message if none found
upload_dir = "uploads"
docx_files = [f for f in os.listdir(upload_dir) if f.endswith(".docx")]

if docx_files:
    test_file = os.path.join(upload_dir, docx_files[0])
    print(f"Testing with: {test_file}")
    try:
        result = parse_docx(test_file)
        print("SUCCESS: parse_docx executed correctly.")
        print(f"HTML Length: {len(result['html'])}")
        print(f"Paragraphs count: {len(result['paragraphs'])}")
        print(f"Sample ID: {result['paragraphs'][0]['id'] if result['paragraphs'] else 'N/A'}")
    except Exception as e:
        print(f"FAILURE: {str(e)}")
else:
    print("No .docx files found in uploads directory to test.")
