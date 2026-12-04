#!/usr/bin/env python3
"""Office -> printable HTML (docx / pptx / xlsx) using python-docx / python-pptx / openpyxl."""
import sys, os, base64, html

def esc(s):
    return html.escape(str(s if s is not None else ''))

def docx_to_html(path):
    from docx import Document
    from docx.table import Table
    from docx.text.paragraph import Paragraph
    doc = Document(path)
    out = []
    body = doc.element.body
    for child in body.iterchildren():
        tag = child.tag.split('}')[-1]
        if tag == 'p':
            p = Paragraph(child, doc)
            text = p.text.strip()
            if not text:
                continue
            style = (p.style.name or '').lower() if p.style is not None else ''
            if style.startswith('heading'):
                lvl = style.replace('heading', '').strip() or '1'
                try: lvl = max(1, min(6, int(lvl)))
                except: lvl = 1
                out.append(f'<h{lvl}>{esc(text)}</h{lvl}>')
            elif 'title' in style:
                out.append(f'<h1 class="title">{esc(text)}</h1>')
            elif 'list' in style:
                out.append(f'<p class="listitem">• {esc(text)}</p>')
            else:
                out.append(f'<p>{esc(text)}</p>')
        elif tag == 'tbl':
            t = Table(child, doc)
            rows = []
            for r in t.rows:
                cells = ''.join(f'<td>{esc(c.text.strip())}</td>' for c in r.cells)
                rows.append(f'<tr>{cells}</tr>')
            out.append('<table>' + ''.join(rows) + '</table>')
    css = """
    body{font-family:-apple-system,'PingFang SC',sans-serif;color:#1c2430;font-size:11pt;line-height:1.8;margin:0}
    h1,h2,h3{color:#0f1520;margin:18px 0 8px} h1{font-size:20pt} h2{font-size:15pt} h3{font-size:12.5pt}
    .title{font-size:24pt;margin:0 0 6px} p{margin:0 0 8px;text-align:justify}
    .listitem{margin:0 0 6px;padding-left:10px}
    table{border-collapse:collapse;width:100%;margin:10px 0;font-size:10pt}
    td,th{border:1px solid #cfd5de;padding:5px 7px;vertical-align:top}
    """
    return f'<html><head><meta charset="utf-8"><style>@page{{size:A4;margin:18mm}}{css}</style></head><body>{"".join(out)}</body></html>'

def pptx_to_html(path):
    from pptx import Presentation
    from pptx.util import Emu
    prs = Presentation(path)
    W = prs.slide_width or Emu(9144000); H = prs.slide_height or Emu(6858000)
    wmm = round(W / 36000, 1) if W else 254
    hmm = round(H / 36000, 1) if H else 190
    slides = []
    for idx, slide in enumerate(prs.slides, 1):
        blocks = []
        for shape in slide.shapes:
            if shape.has_text_frame and shape.text_frame.text.strip():
                for para in shape.text_frame.paragraphs:
                    text = ''.join(r.text for r in para.runs).strip()
                    if not text: continue
                    lvl = para.level if hasattr(para, 'level') else 0
                    if idx and lvl == 0 and not blocks:
                        blocks.append(f'<h2>{esc(text)}</h2>')
                    else:
                        blocks.append(f'<p class="li lvl{lvl}">• {esc(text)}</p>')
        slides.append(f'<section class="slide"><div class="num">{idx}</div>{"".join(blocks)}</section>')
    css = f"""
    @page{{size:{wmm}mm {hmm}mm;margin:0}}
    html,body{{margin:0;font-family:-apple-system,'PingFang SC',sans-serif;color:#1c2430}}
    .slide{{page-break-after:always;width:{wmm}mm;height:{hmm}mm;box-sizing:border-box;padding:14mm 16mm;position:relative;overflow:hidden}}
    .slide:last-child{{page-break-after:auto}}
    .num{{position:absolute;right:10mm;bottom:6mm;font-size:9pt;color:#9aa3ae}}
    h2{{font-size:22pt;color:#0f1520;margin:0 0 9mm}}
    .li{{font-size:13pt;line-height:1.9;margin:0 0 3.5mm;padding-left:8mm}}
    .lvl1{{margin-left:10mm}} .lvl2{{margin-left:20mm}}
    """
    return f'<html><head><meta charset="utf-8"><style>{css}</style></head><body>{"".join(slides)}</body></html>'

def xlsx_to_html(path):
    from openpyxl import load_workbook
    wb = load_workbook(path, data_only=True)
    sheets = []
    for ws in wb.worksheets:
        rows = []
        for row in ws.iter_rows(values_only=True):
            if row is None or all(v is None for v in row):
                continue
            cells = ''.join(f'<td>{esc(v)}</td>' for v in row)
            rows.append(f'<tr>{cells}</tr>')
        sheets.append(f'<h2>{esc(ws.title)}</h2><table>{"".join(rows)}</table>')
    css = """
    @page{size:A4 landscape;margin:12mm}
    body{font-family:-apple-system,'PingFang SC',sans-serif;color:#1c2430;font-size:9pt}
    h2{font-size:14pt;color:#0f1520;margin:0 0 6mm}
    table{border-collapse:collapse;width:100%;margin:0 0 10mm}
    td{border:1px solid #d5dae2;padding:3px 6px;white-space:nowrap}
    tr:nth-child(even) td{background:#f7f8fa}
    """
    return f'<html><head><meta charset="utf-8"><style>{css}</style></head><body>{"".join(sheets)}</body></html>'

def main():
    if len(sys.argv) < 3:
        print('usage: office2html.py <input> <output.html>', file=sys.stderr); sys.exit(2)
    src, out = sys.argv[1], sys.argv[2]
    ext = os.path.splitext(src)[1].lower()
    if ext == '.docx': content = docx_to_html(src)
    elif ext == '.pptx': content = pptx_to_html(src)
    elif ext == '.xlsx': content = xlsx_to_html(src)
    else: raise SystemExit('unsupported: ' + ext)
    with open(out, 'w', encoding='utf-8') as f:
        f.write(content)

if __name__ == '__main__':
    main()
