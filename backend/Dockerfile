FROM python:3.12-slim@sha256:d348349087e79cfc52b4a3eda389c62ff9cee8f71f01cafb9e0f4e3e7eb70c14
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home app && mkdir -p /app/media && chown app:app /app/media
COPY . .
# Local checkouts can have owner-only files and directories.
RUN chmod -R a+rX /app
USER app
EXPOSE 8000
CMD ["gunicorn","core.wsgi:application","--bind","0.0.0.0:8000","--workers","3","--access-logfile","-","--timeout","60"]
