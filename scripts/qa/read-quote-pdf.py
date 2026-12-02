import io
import json
import sys

from pypdf import PdfReader


pdf = PdfReader(io.BytesIO(sys.stdin.buffer.read()), strict=True)
root = pdf.trailer["/Root"]
assert not pdf.is_encrypted and "/OpenAction" not in root and "/AA" not in root
names = root.get("/Names")
if names is not None:
    names = names.get_object()
    assert "/EmbeddedFiles" not in names and "/JavaScript" not in names
pages = []
for page in pdf.pages:
    assert abs(float(page.mediabox.width) - 595.28) < 0.1
    assert abs(float(page.mediabox.height) - 841.89) < 0.1
    assert not page.get("/Annots")
    content = page.extract_text()
    assert content.strip()
    pages.append(content)
print(json.dumps(pages))
