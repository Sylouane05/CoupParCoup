// script.js

const STORAGE_KEY = "coup_par_coup_js_v1";

// État global
let state = {
  questions: [],   // { id, question, propositions: [{text, fun_fact}], intrus_index }
  series: [],      // { id, name, question_ids: [id,...] }
  nextQuestionId: 1,
  nextSeriesId: 1,
};

// État éditeur de question
let questionEditorState = {
  currentQuestionId: null,
  funFacts: Array(7).fill(""),
};

// État éditeur de série
let seriesEditorState = {
  currentSeriesId: null,
};

// État de partie
let gameState = null;

// ---------- Utils ----------

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    const data = JSON.parse(raw);
    if (Array.isArray(data.questions)) state.questions = data.questions;
    if (Array.isArray(data.series)) state.series = data.series;
    state.nextQuestionId =
      typeof data.nextQuestionId === "number"
        ? data.nextQuestionId
        : (state.questions.reduce((max, q) => Math.max(max, q.id || 0), 0) || 0) + 1;
    state.nextSeriesId =
      typeof data.nextSeriesId === "number"
        ? data.nextSeriesId
        : (state.series.reduce((max, s) => Math.max(max, s.id || 0), 0) || 0) + 1;
  } catch (e) {
    console.warn("Erreur de chargement des données:", e);
  }
}

function showScreen(id) {
  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  const screen = document.getElementById(id);
  if (screen) screen.classList.add("active");
}

function getQuestionById(id) {
  return state.questions.find((q) => q.id === id) || null;
}

function getSeriesById(id) {
  return state.series.find((s) => s.id === id) || null;
}

function seriesNameExists(name, excludeId = null) {
  const norm = name.trim().toLowerCase();
  return state.series.some(
    (s) =>
      s.id !== excludeId &&
      s.name &&
      s.name.trim().toLowerCase() === norm
  );
}

function shuffleArray(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function getModeLabel(mode) {
  if (mode === "marathon") return "Marathon";
  if (mode === "sandbox") return "Bac à sable";
  return "Classique";
}

// renvoie la/les séries auxquelles appartient une question
function getSeriesNamesForQuestion(questionId) {
  if (questionId == null) return [];
  return state.series
    .filter((s) => Array.isArray(s.question_ids) && s.question_ids.includes(questionId))
    .map((s) => s.name);
}

// ---------- Import / Export JSON ----------

function exportStateAsJSON() {
  const data = {
    questions: state.questions,
    series: state.series,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "coup_par_coup_data.json";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function importStateFromObject(obj) {
  if (!obj || !Array.isArray(obj.questions) || !Array.isArray(obj.series)) {
    alert("Fichier JSON invalide : il doit contenir 'questions' et 'series'.");
    return;
  }

  state.questions = obj.questions;
  state.series = obj.series;

  state.nextQuestionId =
    (state.questions.reduce((max, q) => Math.max(max, q.id || 0), 0) || 0) + 1;
  state.nextSeriesId =
    (state.series.reduce((max, s) => Math.max(max, s.id || 0), 0) || 0) + 1;

  saveState();
  alert("Données importées avec succès !");
  showScreen("screen-menu");
}

function setupImportExportScreen() {
  const btnExport = document.getElementById("btn-export-json");
  const btnImport = document.getElementById("btn-import-json");
  const btnBack = document.getElementById("btn-import-back");
  const fileInput = document.getElementById("json-file-input");

  if (btnExport) {
    btnExport.addEventListener("click", () => {
      exportStateAsJSON();
    });
  }

  if (btnImport && fileInput) {
    btnImport.addEventListener("click", () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        alert("Choisis d'abord un fichier JSON à importer.");
        return;
      }
      if (
        !confirm(
          "Importer ce fichier va remplacer toutes les questions et séries actuelles. Continuer ?"
        )
      ) {
        return;
      }

      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const obj = JSON.parse(e.target.result);
          importStateFromObject(obj);
        } catch (err) {
          console.error(err);
          alert("Impossible de lire ce fichier JSON.");
        }
      };
      reader.readAsText(file, "utf-8");
    });
  }

  if (btnBack) {
    btnBack.addEventListener("click", () => {
      showScreen("screen-menu");
    });
  }
}

// ---------- MENU ----------

function setupMenu() {
  document
    .getElementById("btn-menu-create-question")
    .addEventListener("click", () => {
      openQuestionEditor(null);
    });

  document
    .getElementById("btn-menu-view-questions")
    .addEventListener("click", () => {
      renderQuestionsList();
      renderQuestionsListSeriesDropdown();
      showScreen("screen-questions-list");
    });

  document
    .getElementById("btn-menu-create-series")
    .addEventListener("click", () => {
      openSeriesEditor(null);
    });

  document
    .getElementById("btn-menu-view-series")
    .addEventListener("click", () => {
      renderSeriesList();
      showScreen("screen-series-list");
    });

  document
    .getElementById("btn-menu-play")
    .addEventListener("click", () => {
      renderPregameSeries();
      showScreen("screen-pregame");
    });

  document
    .getElementById("btn-menu-import-export")
    .addEventListener("click", () => {
      showScreen("screen-import-export");
    });
}

// ---------- ÉDITEUR DE QUESTION ----------

function buildQuestionEditorRows() {
  const container = document.getElementById("qe-answers");
  container.innerHTML = "";
  for (let i = 0; i < 7; i++) {
    const row = document.createElement("div");
    row.className = "answer-row";
    row.dataset.index = String(i);

    const lbl = document.createElement("span");
    lbl.className = "answer-label";
    lbl.textContent = (i + 1) + ".";

    const input = document.createElement("input");
    input.type = "text";
    input.className = "answer-input";
    input.placeholder = `Réponse ${i + 1}`;

    const intrusLabel = document.createElement("label");
    intrusLabel.className = "answer-intrus-label";
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "qe-intrus";
    radio.value = String(i);
    if (i === 0) radio.checked = true;
    intrusLabel.appendChild(radio);
    intrusLabel.appendChild(document.createTextNode(" Intrus"));

    const btnFun = document.createElement("button");
    btnFun.type = "button";
    btnFun.className = "btn-funfact";
    btnFun.textContent = "?";
    btnFun.addEventListener("click", () => editFunFactForAnswer(i));

    row.appendChild(lbl);
    row.appendChild(input);
    row.appendChild(intrusLabel);
    row.appendChild(btnFun);
    container.appendChild(row);
  }
}

function editFunFactForAnswer(idx) {
  const current = questionEditorState.funFacts[idx] || "";
  const result = window.prompt(
    `Fun fact pour la réponse ${idx + 1} (facultatif) :`,
    current
  );
  if (result === null) return;
  questionEditorState.funFacts[idx] = result.trim();
}

function openQuestionEditor(questionId) {
  questionEditorState.currentQuestionId = questionId;
  questionEditorState.funFacts = Array(7).fill("");

  buildQuestionEditorRows();

  const titleEl = document.getElementById("qe-title");
  const questionInput = document.getElementById("qe-question");
  const radios = document.querySelectorAll("input[name='qe-intrus']");
  questionInput.value = "";

  if (questionId == null) {
    titleEl.textContent = "Créer une question";
    radios.forEach((r) => {
      r.checked = r.value === "0";
    });
  } else {
    const q = getQuestionById(questionId);
    if (!q) {
      alert("Question introuvable.");
      showScreen("screen-menu");
      return;
    }
    titleEl.textContent = "Modifier une question";
    questionInput.value = q.question || "";

    const answersInputs = document.querySelectorAll(
      "#qe-answers .answer-row .answer-input"
    );
    for (let i = 0; i < 7; i++) {
      const prop = q.propositions && q.propositions[i];
      if (answersInputs[i]) {
        answersInputs[i].value = prop ? prop.text || "" : "";
      }
      questionEditorState.funFacts[i] = prop ? (prop.fun_fact || "") : "";
    }

    radios.forEach((r) => {
      r.checked = Number(r.value) === (q.intrus_index || 0);
    });
  }

  showScreen("screen-question-editor");
}

function setupQuestionEditor() {
  document
    .getElementById("btn-qe-cancel")
    .addEventListener("click", () => showScreen("screen-menu"));

  document
    .getElementById("btn-qe-save")
    .addEventListener("click", () => {
      const questionText = document.getElementById("qe-question").value.trim();
      if (!questionText) {
        alert("Merci de saisir une question.");
        return;
      }
      const answerInputs = document.querySelectorAll(
        "#qe-answers .answer-row .answer-input"
      );
      const answers = [];
      for (let i = 0; i < 7; i++) {
        const val = (answerInputs[i].value || "").trim();
        if (!val) {
          alert("Merci de remplir les 7 propositions.");
          return;
        }
        answers.push(val);
      }
      const intrusRadio = document.querySelector("input[name='qe-intrus']:checked");
      const intrusIndex = intrusRadio ? Number(intrusRadio.value) : 0;
      if (intrusIndex < 0 || intrusIndex > 6) {
        alert("Merci de choisir une proposition comme intrus.");
        return;
      }

      const propositions = answers.map((txt, i) => ({
        text: txt,
        fun_fact: questionEditorState.funFacts[i] || "",
      }));

      const data = {
        question: questionText,
        propositions,
        intrus_index: intrusIndex,
      };

      saveQuestionFromEditor(questionEditorState.currentQuestionId, data);
    });
}

function saveQuestionFromEditor(questionId, data) {
  if (questionId == null) {
    data.id = state.nextQuestionId++;
    state.questions.push(data);
  } else {
    const existing = getQuestionById(questionId);
    if (existing) {
      existing.question = data.question;
      existing.propositions = data.propositions;
      existing.intrus_index = data.intrus_index;
    } else {
      data.id = questionId;
      state.questions.push(data);
    }
  }
  saveState();
  alert("Question enregistrée.");
  showScreen("screen-menu");
}

// ---------- LISTE DES QUESTIONS ----------

function renderQuestionsList() {
  const container = document.getElementById("questions-list");
  container.innerHTML = "";
  if (state.questions.length === 0) {
    container.innerHTML = "<p>Aucune question enregistrée pour l'instant.</p>";
    return;
  }

  state.questions.forEach((q) => {
    const item = document.createElement("div");
    item.className = "list-item";

    const check = document.createElement("input");
    check.type = "checkbox";
    check.className = "checkbox";
    check.dataset.id = String(q.id);

    const title = document.createElement("div");
    title.className = "list-item-title";
    title.textContent =
      q.question.length > 90 ? q.question.slice(0, 87) + "..." : q.question;

    const editBtn = document.createElement("button");
    editBtn.className = "btn secondary small";
    editBtn.textContent = "Modifier";
    editBtn.addEventListener("click", () => openQuestionEditor(q.id));

    const delBtn = document.createElement("button");
    delBtn.className = "btn small";
    delBtn.style.background = "#cc3300";
    delBtn.textContent = "Supprimer";
    delBtn.addEventListener("click", () => {
      if (confirm("Supprimer cette question ?")) {
        deleteQuestion(q.id);
        renderQuestionsList();
        renderQuestionsListSeriesDropdown();
      }
    });

    item.appendChild(check);
    item.appendChild(title);
    item.appendChild(editBtn);
    item.appendChild(delBtn);

    container.appendChild(item);
  });
}

function renderQuestionsListSeriesDropdown() {
  const select = document.getElementById("ql-series-select");
  select.innerHTML = "";
  if (state.series.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Aucune série (crée une série d'abord)";
    select.appendChild(opt);
    select.disabled = true;
    return;
  }
  select.disabled = false;
  state.series.forEach((s) => {
    const opt = document.createElement("option");
    opt.value = String(s.id);
    opt.textContent = `${s.name} (${s.question_ids.length} questions)`;
    select.appendChild(opt);
  });
}

function deleteQuestion(id) {
  state.questions = state.questions.filter((q) => q.id !== id);
  state.series.forEach((s) => {
    s.question_ids = s.question_ids.filter((qid) => qid !== id);
  });
  saveState();
}

function addQuestionToSeries(qid, sid) {
  const s = getSeriesById(sid);
  if (!s) return false;
  if (!s.question_ids.includes(qid)) {
    s.question_ids.push(qid);
    return true;
  }
  return false;
}

function setupQuestionsList() {
  document
    .getElementById("btn-ql-back")
    .addEventListener("click", () => showScreen("screen-menu"));

  document
    .getElementById("btn-ql-add-to-series")
    .addEventListener("click", () => {
      const select = document.getElementById("ql-series-select");
      const sid = Number(select.value);
      if (!sid) {
        alert("Merci de choisir une série.");
        return;
      }

      const checks = document.querySelectorAll(
        "#questions-list input.checkbox"
      );
      const selectedIds = [];
      checks.forEach((ch) => {
        if (ch.checked) {
          selectedIds.push(Number(ch.dataset.id));
        }
      });

      if (selectedIds.length === 0) {
        alert("Coche au moins une question.");
        return;
      }

      let addedCount = 0;
      selectedIds.forEach((qid) => {
        if (addQuestionToSeries(qid, sid)) {
          addedCount++;
        }
      });
      saveState();
      renderQuestionsListSeriesDropdown();

      if (addedCount > 0) {
        alert(`${addedCount} question(s) ajoutée(s) à la série.`);
      } else {
        alert("Toutes ces questions étaient déjà dans la série.");
      }
    });
}

// ---------- LISTE / ÉDITEUR DE SÉRIE ----------

function renderSeriesList() {
  const container = document.getElementById("series-list");
  container.innerHTML = "";
  if (state.series.length === 0) {
    container.innerHTML =
      "<p>Aucune série enregistrée. Crée-en une avec le bouton ci-dessous.</p>";
    return;
  }

  state.series.forEach((s) => {
    const item = document.createElement("div");
    item.className = "list-item";

    const meta = document.createElement("div");
    meta.className = "list-item-meta";
    meta.textContent = `#${s.id}`;

    const title = document.createElement("div");
    title.className = "list-item-title";
    title.textContent = s.name;

    const count = document.createElement("div");
    count.className = "list-item-meta";
    count.textContent = `${s.question_ids.length} question(s)`;

    const editBtn = document.createElement("button");
    editBtn.className = "btn secondary small";
    editBtn.textContent = "Modifier";
    editBtn.addEventListener("click", () => openSeriesEditor(s.id));

    const delBtn = document.createElement("button");
    delBtn.className = "btn small";
    delBtn.style.background = "#cc3300";
    delBtn.textContent = "Supprimer";
    delBtn.addEventListener("click", () => {
      if (confirm("Supprimer cette série ?")) {
        state.series = state.series.filter((x) => x.id !== s.id);
        saveState();
        renderSeriesList();
      }
    });

    item.appendChild(meta);
    item.appendChild(title);
    item.appendChild(count);
    item.appendChild(editBtn);
    item.appendChild(delBtn);

    container.appendChild(item);
  });
}

function openSeriesEditor(seriesId) {
  seriesEditorState.currentSeriesId = seriesId;
  const nameInput = document.getElementById("se-name");
  const title = document.getElementById("se-title");
  nameInput.value = "";

  const s = seriesId == null ? null : getSeriesById(seriesId);
  let selectedIds = [];

  if (!s) {
    title.textContent = "Créer une série";
    selectedIds = [];
  } else {
    title.textContent = "Modifier une série";
    nameInput.value = s.name || "";
    selectedIds = s.question_ids || [];
  }

  renderSeriesEditorQuestions(selectedIds);
  showScreen("screen-series-editor");
}

function renderSeriesEditorQuestions(selectedIds) {
  const container = document.getElementById("se-questions");
  container.innerHTML = "";
  if (state.questions.length === 0) {
    container.innerHTML =
      "<p>Aucune question enregistrée. Crée d'abord des questions.</p>";
    return;
  }

  const selectedSet = new Set(selectedIds);

  state.questions.forEach((q) => {
    const row = document.createElement("div");
    row.className = "list-item";

    const check = document.createElement("input");
    check.type = "checkbox";
    check.className = "checkbox";
    check.dataset.id = String(q.id);
    check.checked = selectedSet.has(q.id);

    const title = document.createElement("div");
    title.className = "list-item-title";
    title.textContent =
      q.question.length > 80 ? q.question.slice(0, 77) + "..." : q.question;

    row.appendChild(check);
    row.appendChild(title);
    container.appendChild(row);
  });
}

function saveSeriesFromEditor() {
  const id = seriesEditorState.currentSeriesId;
  const name = document.getElementById("se-name").value.trim();
  if (!name) {
    alert("Merci de saisir un nom pour la série.");
    return;
  }

  if (seriesNameExists(name, id)) {
    alert(
      "Une série avec ce nom existe déjà.\nChange le nom ou modifie la série existante."
    );
    return;
  }

  const checks = document.querySelectorAll("#se-questions input.checkbox");
  const questionIds = [];
  checks.forEach((ch) => {
    if (ch.checked) {
      questionIds.push(Number(ch.dataset.id));
    }
  });

  const data = {
    name,
    question_ids: questionIds,
  };

  if (id == null) {
    data.id = state.nextSeriesId++;
    state.series.push(data);
  } else {
    const s = getSeriesById(id);
    if (s) {
      s.name = data.name;
      s.question_ids = data.question_ids;
    } else {
      data.id = id;
      state.series.push(data);
    }
  }

  saveState();
  alert("Série enregistrée.");
  renderSeriesList();
  showScreen("screen-series-list");
}

function setupSeriesScreens() {
  document
    .getElementById("btn-sl-create")
    .addEventListener("click", () => openSeriesEditor(null));
  document
    .getElementById("btn-sl-back")
    .addEventListener("click", () => showScreen("screen-menu"));

  document
    .getElementById("btn-se-cancel")
    .addEventListener("click", () => {
      renderSeriesList();
      showScreen("screen-series-list");
    });

  document
    .getElementById("btn-se-save")
    .addEventListener("click", saveSeriesFromEditor);
}

// ---------- PRÉPARATION DE PARTIE (3 modes) ----------

function renderPregameSeries() {
  const select = document.getElementById("pg-series-select");
  const marathonContainer = document.getElementById("pg-marathon-series");
  if (!select || !marathonContainer) return;

  select.innerHTML = "";
  marathonContainer.innerHTML = "";

  if (state.series.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "Aucune série (crée une série d'abord)";
    select.appendChild(opt);
    select.disabled = true;
    marathonContainer.innerHTML = "<p>Aucune série disponible.</p>";
  } else {
    select.disabled = false;
    state.series.forEach((s) => {
      const opt = document.createElement("option");
      opt.value = String(s.id);
      opt.textContent = `${s.name} (${s.question_ids.length} questions)`;
      select.appendChild(opt);

      const row = document.createElement("label");
      row.className = "series-check-row";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.value = String(s.id);
      row.appendChild(cb);
      row.appendChild(
        document.createTextNode(` ${s.name} (${s.question_ids.length} questions)`)
      );
      marathonContainer.appendChild(row);
    });
  }
}

function getSelectedGameMode() {
  const radios = document.querySelectorAll("input[name='pg-mode']");
  let mode = "classic";
  radios.forEach((r) => {
    if (r.checked) mode = r.value;
  });
  return mode;
}

function updatePregameVisibility() {
  const mode = getSelectedGameMode();
  const classicGroup = document.getElementById("pg-series-classic-group");
  const marathonGroup = document.getElementById("pg-series-marathon-group");
  if (!classicGroup || !marathonGroup) return;

  if (mode === "classic") {
    classicGroup.style.display = "";
    marathonGroup.style.display = "none";
  } else if (mode === "marathon") {
    classicGroup.style.display = "none";
    marathonGroup.style.display = "";
  } else {
    // sandbox
    classicGroup.style.display = "none";
    marathonGroup.style.display = "none";
  }
}

function setupPregame() {
  document
    .getElementById("btn-pg-back")
    .addEventListener("click", () => showScreen("screen-menu"));

  document
    .querySelectorAll("input[name='pg-mode']")
    .forEach((r) => {
      r.addEventListener("change", updatePregameVisibility);
    });

  document
    .getElementById("btn-pg-start")
    .addEventListener("click", () => {
      const mode = getSelectedGameMode();

      // joueurs
      const radios = document.querySelectorAll(
        "input[name='pg-players-count']"
      );
      let numPlayers = 1;
      radios.forEach((r) => {
        if (r.checked) numPlayers = Number(r.value);
      });
      if (numPlayers < 1) numPlayers = 1;
      if (numPlayers > 3) numPlayers = 3;

      const nameInputs = document.querySelectorAll(".pg-player-name");
      const names = [];
      for (let i = 0; i < numPlayers; i++) {
        const val = (nameInputs[i].value || "").trim();
        names.push(val || `Joueur ${i + 1}`);
      }

      let questions = [];

      if (mode === "classic") {
        const seriesSelect = document.getElementById("pg-series-select");
        const sid = Number(seriesSelect.value);
        const s = getSeriesById(sid);
        if (!s) {
          alert("Merci de choisir une série.");
          return;
        }
        if (!s.question_ids || s.question_ids.length === 0) {
          alert("Cette série ne contient aucune question.");
          return;
        }
        questions = state.questions.filter((q) =>
          s.question_ids.includes(q.id)
        );
      } else if (mode === "marathon") {
        const marathonContainer = document.getElementById("pg-marathon-series");
        const checks = marathonContainer.querySelectorAll("input[type='checkbox']");
        const selectedSeriesIds = [];
        checks.forEach((cb) => {
          if (cb.checked) selectedSeriesIds.push(Number(cb.value));
        });
        if (selectedSeriesIds.length === 0) {
          alert("Choisis au moins une série pour le marathon.");
          return;
        }
        const selectedIdSet = new Set(selectedSeriesIds);
        const qidSet = new Set();
        state.series.forEach((s) => {
          if (!selectedIdSet.has(s.id)) return;
          (s.question_ids || []).forEach((qid) => qidSet.add(qid));
        });
        questions = state.questions.filter((q) => qidSet.has(q.id));
      } else {
        // sandbox : toutes les séries, mélangées
        const qidSet = new Set();
        state.series.forEach((s) => {
          (s.question_ids || []).forEach((qid) => qidSet.add(qid));
        });
        if (qidSet.size === 0) {
          alert("Aucune question n'est associée à une série.");
          return;
        }
        questions = state.questions.filter((q) => qidSet.has(q.id));
      }

      if (questions.length === 0) {
        alert("Aucune question trouvée pour ce mode.");
        return;
      }

      const shuffled = shuffleArray(questions);
      startGame(shuffled, names, mode);
    });

  updatePregameVisibility();
}

// ---------- JEU (score max au départ, -1 sur erreur) ----------

function renderGameHeader() {
  const progressEl = document.getElementById("game-progress");
  const currentPlayerEl = document.getElementById("game-current-player");
  const playersEl = document.getElementById("game-players");

  const qIndex = gameState.currentQuestionIndex;
  const total = gameState.questions.length;
  const players = gameState.players;
  const currentIdx = gameState.currentPlayerIndex;

  const modeLabel = getModeLabel(gameState.mode || "classic");
  progressEl.textContent = `${modeLabel} — Question ${qIndex + 1} / ${total}`;
  currentPlayerEl.textContent = `Au tour de ${players[currentIdx].name}`;

  const parts = players.map((p, i) => {
    let label = p.name;
    if (i === currentIdx) label = `[${label}]`;
    return `${label}: ${p.score}`;
  });
  playersEl.textContent = parts.join("   ");
}

function renderGameQuestion() {
  const q = gameState.questions[gameState.currentQuestionIndex];

  const questionEl = document.getElementById("game-question-text");
  const seriesEl = document.getElementById("game-question-series");
  const answersContainer = document.getElementById("game-answers");

  answersContainer.innerHTML = "";
  questionEl.textContent = q.question;

  // Affichage série(s)
  if (seriesEl) {
    const names = getSeriesNamesForQuestion(q.id);
    if (names.length > 0) {
      seriesEl.textContent = "Série : " + names.join(" · ");
      seriesEl.style.display = "";
    } else {
      seriesEl.textContent = "";
      seriesEl.style.display = "none";
    }
  }

  renderGameHeader();

  q.propositions.forEach((prop, idx) => {
    const row = document.createElement("div");
    row.className = "game-answer-row";
    row.dataset.index = String(idx);

    const btn = document.createElement("button");
    btn.className = "game-answer-button";
    btn.textContent = prop.text;
    btn.addEventListener("click", () => onGameAnswerClick(idx));

    const funBtn = document.createElement("button");
    funBtn.className = "game-funfact-button hidden";
    funBtn.textContent = "?";
    funBtn.addEventListener("click", () => {
      const ff = (prop.fun_fact || "").trim();
      if (!ff) {
        alert("Pas de fun fact pour cette réponse.");
      } else {
        alert(ff);
      }
    });

    row.appendChild(btn);
    row.appendChild(funBtn);
    answersContainer.appendChild(row);
  });
}

function showAllFunFactButtons() {
  document
    .querySelectorAll("#game-answers .game-funfact-button")
    .forEach((b) => b.classList.remove("hidden"));
}

function onGameAnswerClick(idx) {
  const q = gameState.questions[gameState.currentQuestionIndex];
  const answerRows = document.querySelectorAll("#game-answers .game-answer-row");
  const row = answerRows[idx];
  if (!row) return;
  const btn = row.querySelector(".game-answer-button");
  const funBtn = row.querySelector(".game-funfact-button");
  if (!btn || !funBtn) return;
  if (btn.disabled) return;

  const players = gameState.players;
  const currentIdx = gameState.currentPlayerIndex;

  funBtn.classList.remove("hidden");

  const wasIntrus = idx === q.intrus_index;

  if (wasIntrus) {
    // Mauvaise réponse : -1 point
    players[currentIdx].score -= 1;
    btn.classList.add("intrus");
    btn.disabled = true;
    document
      .querySelectorAll("#game-answers .game-answer-button")
      .forEach((b) => (b.disabled = true));
    showAllFunFactButtons();
    handleAfterAnswer(true);
  } else {
    // Bonne réponse : score inchangé
    btn.classList.add("correct");
    btn.disabled = true;

    // Vérifier si toutes les bonnes réponses sont trouvées
    let finished = true;
    q.propositions.forEach((_, i) => {
      if (i === q.intrus_index) return;
      const r = answerRows[i];
      if (!r) return;
      const b = r.querySelector(".game-answer-button");
      if (b && !b.disabled) {
        finished = false;
      }
    });

    if (finished) {
      const intrusRow = answerRows[q.intrus_index];
      if (intrusRow) {
        const intrusBtn = intrusRow.querySelector(".game-answer-button");
        if (intrusBtn) intrusBtn.disabled = true;
      }
      showAllFunFactButtons();
      handleAfterAnswer(false);
    } else {
      handleAfterAnswer(false);
    }
  }

  renderGameHeader();
}

function handleAfterAnswer(_wasIntrus) {
  // Plus de vies, plus d'élimination : on tourne juste entre les joueurs
  advanceToNextPlayer();
  renderGameHeader();
}

function advanceToNextPlayer() {
  const players = gameState.players;
  const n = players.length;
  if (n <= 1) return;
  gameState.currentPlayerIndex = (gameState.currentPlayerIndex + 1) % n;
}

function skipQuestion() {
  if (!gameState || !gameState.questions.length) return;

  gameState.currentQuestionIndex += 1;
  if (gameState.currentQuestionIndex >= gameState.questions.length) {
    endGame("Vous avez terminé toutes les questions.");
    return;
  }
  renderGameQuestion();
}

// ---------- FIN DE PARTIE (classement par score) ----------

function endGame(reason) {
  const messageEl = document.getElementById("game-over-message");
  const summaryEl = document.getElementById("game-over-summary");

  const playersSnapshot = gameState ? gameState.players.map((p) => ({ ...p })) : [];
  const totalQuestions = gameState ? gameState.questions.length : 0;
  const answeredQuestions = gameState ? gameState.currentQuestionIndex + 1 : 0;
  const modeLabel = gameState ? getModeLabel(gameState.mode) : "Classique";

  const ranking = playersSnapshot.slice().sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.name.localeCompare(b.name);
  });

  messageEl.textContent = reason || "Fin de la partie.";

  let html = "";
  html += `<p>Mode : <strong>${modeLabel}</strong></p>`;
  html += `<p>Questions jouées : ${answeredQuestions} / ${totalQuestions}</p>`;
  html += `<table class="go-table">`;
  html += `<thead><tr><th>Joueur</th><th>Score final</th></tr></thead><tbody>`;
  ranking.forEach((p) => {
    html += `<tr><td>${p.name}</td><td>${p.score}</td></tr>`;
  });
  html += `</tbody></table>`;

  summaryEl.innerHTML = html;

  gameState = null;
  showScreen("screen-game-over");
}

function startGame(questions, playerNames, mode) {
  const maxScore = questions.length; // score de départ pour chaque joueur
  gameState = {
    mode: mode || "classic",
    questions,
    currentQuestionIndex: 0,
    players: playerNames.map((name) => ({ name, score: maxScore })),
    currentPlayerIndex: 0,
  };

  renderGameQuestion();
  showScreen("screen-game");
}

function setupGameScreen() {
  document
    .getElementById("btn-game-back-menu")
    .addEventListener("click", () => {
      gameState = null;
      showScreen("screen-menu");
    });

  document
    .getElementById("btn-game-skip")
    .addEventListener("click", () => skipQuestion());
}

// ---------- ÉCRAN FIN DE PARTIE ----------

function setupGameOverScreen() {
  document
    .getElementById("btn-go-back-menu")
    .addEventListener("click", () => {
      showScreen("screen-menu");
    });

  document
    .getElementById("btn-go-play-again")
    .addEventListener("click", () => {
      renderPregameSeries();
      showScreen("screen-pregame");
    });
}

// ---------- INIT ----------

function init() {
  loadState();
  setupMenu();
  setupQuestionEditor();
  setupQuestionsList();
  setupSeriesScreens();
  setupPregame();
  setupGameScreen();
  setupGameOverScreen();
  setupImportExportScreen();
  buildQuestionEditorRows();
  showScreen("screen-menu");
}

document.addEventListener("DOMContentLoaded", init);
