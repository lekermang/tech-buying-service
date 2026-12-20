FROM python:3.12-slim
WORKDIR /app
COPY bot.py pair.py test_bot.py ./
RUN python -m unittest -v && useradd --system --uid 10001 ownerbot
USER 10001
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
CMD ["python", "bot.py"]
