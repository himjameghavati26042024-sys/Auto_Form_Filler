import html

js_files = [
    "jquiry.js",
    "costum.js",
    "layout.js",
    "Mywork.js",
    "app.js",
]


def generate_html(filename="index.html"):
    html_content = """<!DOCTYPE html>
<html lang=\"en\">
<head>
  <meta charset=\"UTF-8\" />
  <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\" />
  <title>My Project</title>
</head>
<body>
  <h1>Welcome to MeghaSingh</h1>

  <!-- Your content goes here -->

"""

    for js_file in js_files:
        html_content += f"  <script src=\"{html.escape(js_file)}\"></script>\n"

    html_content += "</body>\n</html>\n"

    with open(filename, "w", encoding="utf-8") as f:
        f.write(html_content)

    return filename


if __name__ == "__main__":
    output_file = generate_html()
    print(f"Generated {output_file} with JS imports.")