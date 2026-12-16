
const fileInput = document.getElementById("fileInput");
const documentsBox = document.getElementById("documents");
const timelineBox = document.getElementById("timeline");
const statusBox = document.getElementById("status");
const summaryBox = document.getElementById("summary");

const docCount = document.getElementById("docCount");
const eventCount = document.getElementById("eventCount");
const reviewCount = document.getElementById("reviewCount");

let documents = [];
let nextId = 1;

if (window.pdfjsLib) {
  pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

function setStatus(message, isError = false) {
  statusBox.textContent = message;
  statusBox.classList.toggle("error", isError);
}

function formatDate(dateString) {
  const match = dateString.match(
    /^(\d{2})[./-](\d{2})[./-](\d{4})$/
  );

  if (match) {
    return `${match[1]}.${match[2]}.${match[3]}`;
  }

  const iso = dateString.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (iso) {
    return `${iso[3]}.${iso[2]}.${iso[1]}`;
  }

  return dateString;
}

function parseDate(dateString) {
  const normalized = formatDate(dateString);
  const parts = normalized.split(".");

  if (parts.length !== 3) return null;

  const day = Number(parts[0]);
  const month = Number(parts[1]);
  const year = Number(parts[2]);

  const date = new Date(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

function findDates(text) {
  const pattern =
    /\b(?:\d{2}[./-]\d{2}[./-]\d{4}|\d{4}-\d{2}-\d{2})\b/g;

  const matches = text.match(pattern) || [];

  return [...new Set(matches)]
    .filter(value => parseDate(value))
    .map(formatDate);
}

async function extractPdfText(file) {
  if (!window.pdfjsLib) {
    throw new Error(
      "Не удалось загрузить библиотеку PDF. Проверь подключение к интернету."
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());

  const pdf = await pdfjsLib.getDocument({
    data: bytes
  }).promise;

  let fullText = "";

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();

    const pageText = content.items
      .map(item => item.str || "")
      .join(" ");

    fullText += "\n" + pageText;
  }

  return fullText.trim();
}

function createDocumentElement(doc) {
  const item = document.createElement("article");
  item.className = "document";

  const icon = document.createElement("div");
  icon.className = "file-icon";
  icon.textContent = "PDF";

  const info = document.createElement("div");
  info.className = "file-info";

  const name = document.createElement("strong");
  name.textContent = doc.name;

  const details = document.createElement("small");
  details.textContent = doc.error
    ? "Ошибка обработки документа"
    : `Текст извлечён · Найдено дат: ${doc.dates.length}`;

  const actions = document.createElement("div");
  actions.className = "file-actions";

  const toggleButton = document.createElement("button");
  toggleButton.className = "small-button";
  toggleButton.textContent = "Посмотреть извлечённый текст";

  const deleteButton = document.createElement("button");
  deleteButton.className = "small-button";
  deleteButton.textContent = "Удалить";

  const preview = document.createElement("pre");
  preview.className = "extracted-text hidden";
  preview.textContent = doc.error
    ? doc.error
    : doc.text || "В документе не найден текст.";

  toggleButton.addEventListener("click", () => {
    const isHidden = preview.classList.toggle("hidden");
    toggleButton.textContent = isHidden
      ? "Посмотреть извлечённый текст"
      : "Скрыть текст";
  });

  deleteButton.addEventListener("click", () => {
    documents = documents.filter(item => item.id !== doc.id);
    renderAll();
    setStatus("Документ удалён из списка.");
  });

  actions.append(toggleButton, deleteButton);
  info.append(name, details, actions, preview);
  item.append(icon, info);

  return item;
}

function renderDocuments() {
  documentsBox.replaceChildren();

  if (documents.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "Здесь появятся загруженные документы.";
    documentsBox.appendChild(empty);
    return;
  }

  documents.forEach(doc => {
    documentsBox.appendChild(createDocumentElement(doc));
  });
}

function renderTimeline() {
  timelineBox.replaceChildren();

  const events = [];

  documents.forEach(doc => {
    doc.dates.forEach(date => {
      events.push({
        date,
        parsed: parseDate(date),
        name: doc.name
      });
    });
  });

  events.sort((a, b) => a.parsed - b.parsed);

  const uniqueEvents = [];
  const seen = new Set();

  events.forEach(event => {
    const key = `${event.date}|${event.name}`;

    if (!seen.has(key)) {
      seen.add(key);
      uniqueEvents.push(event);
    }
  });

  eventCount.textContent = uniqueEvents.length;

  if (uniqueEvents.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent =
      "В обработанных документах пока не обнаружены даты.";
    timelineBox.appendChild(empty);
    return;
  }

  uniqueEvents.forEach(event => {
    const element = document.createElement("div");
    element.className = "timeline-event";

    const date = document.createElement("strong");
    date.textContent = event.date;

    const description = document.createElement("p");
    description.textContent =
      `Дата найдена в документе: ${event.name}`;

    element.append(date, description);
    timelineBox.appendChild(element);
  });
}

function renderSummary() {
  summaryBox.replaceChildren();

  const successful = documents.filter(doc => !doc.error);
  const dates = new Set(
    successful.flatMap(doc => doc.dates)
  );

  const intro = document.createElement("p");
  intro.textContent =
    `Обработано документов: ${successful.length}. ` +
    `Обнаружено уникальных дат: ${dates.size}.`;

  const note = document.createElement("p");
  note.className = "muted";
  note.style.marginTop = "10px";
  note.textContent =
    "Это техническое резюме извлечения текста. " +
    "Даты могут относиться к разным событиям. " +
    "Их значение не интерпретируется системой.";

  summaryBox.append(intro, note);
}

function renderAll() {
  docCount.textContent = documents.length;
  reviewCount.textContent =
    documents.filter(doc => doc.error).length;

  renderDocuments();
  renderTimeline();
  renderSummary();
}

async function processFile(file) {
  const duplicate = documents.some(doc =>
    doc.name === file.name &&
    doc.size === file.size &&
    doc.lastModified === file.lastModified
  );

  if (duplicate) {
    setStatus(`Файл "${file.name}" уже добавлен.`);
    return;
  }

  const doc = {
    id: nextId++,
    name: file.name,
    size: file.size,
    lastModified: file.lastModified,
    text: "",
    dates: [],
    error: null
  };

  documents.push(doc);
  renderAll();

  setStatus(`Обрабатывается файл: ${file.name}`);

  try {
    if (file.type !== "application/pdf" &&
        !file.name.toLowerCase().endsWith(".pdf")) {
      throw new Error("Поддерживаются только PDF-файлы.");
    }

    doc.text = await extractPdfText(file);

    if (!doc.text) {
      doc.error =
        "Текст не найден. Возможно, PDF содержит только скан изображений. " +
        "Распознавание изображений (OCR) пока не поддерживается.";
    } else {
      doc.dates = findDates(doc.text);
    }

  } catch (error) {
    doc.error = error.message || "Не удалось прочитать PDF.";
  }

  renderAll();

  if (doc.error) {
    setStatus(`${file.name}: ${doc.error}`, true);
  } else {
    setStatus(
      `Готово: ${file.name}. Найдено дат: ${doc.dates.length}.`
    );
  }
}

fileInput.addEventListener("change", async () => {
  const files = Array.from(fileInput.files || []);

  if (files.length === 0) return;

  for (const file of files) {
    await processFile(file);
  }

  fileInput.value = "";
});

renderAll();
