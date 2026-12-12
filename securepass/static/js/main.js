import { analyze } from "./analysis.js";
import { generatePassword } from "./generator.js";

const byId = id => document.getElementById(id);
const sample = byId("sample");
const clear = byId("clear");
const visibility = byId("visibility");
const analyzer = byId("analyzer");
const rules = document.querySelectorAll("[data-rule]");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function showCheck(id, active, message, empty) {
  const element = byId(id);
  element.textContent = empty ? "—" : active ? message : "None found";
  element.classList.toggle("flag", !empty && active);
  element.classList.toggle("passed", !empty && !active);
}

function reveal(field, button, visible) {
  field.type = visible ? "text" : "password";
  const label = field === sample ? "password" : "generated password";
  button.title = (visible ? "Hide " : "Show ") + label;
  button.setAttribute("aria-label", button.title);
}

function updateMeter(meter, { score, level }) {
  meter.setAttribute("aria-valuenow", score);
  meter.setAttribute("aria-valuetext", level ? score + " out of 100, " + level : "Awaiting input");
  // Each segment represents 20 points, including partially filled segments.
  Array.from(meter.children).forEach((segment, index) => {
    const fraction = Math.max(0, Math.min(1, score / 20 - index));
    segment.style.setProperty("--fill", fraction);
  });
}

function updateScore(result) {
  const { score, level, entropy } = result;
  const label = level || "Awaiting input";
  analyzer.dataset.level = level || "empty";
  byId("level").textContent = label;
  byId("compact-score").textContent = level ? score + "/100" : "";
  const number = byId("score");
  if (number.textContent !== String(score) && !reducedMotion.matches) {
    number.getAnimations().forEach(animation => animation.cancel());
    number.animate([{ transform: "translateY(2px)", opacity: .84 }, { transform: "none", opacity: 1 }],
                   { duration: 200, easing: "ease-out" });
  }
  number.textContent = score;
  byId("summary").textContent = level ? level + ", " + score + " out of 100" : label;
  byId("entropy").textContent = entropy + " bits";
  byId("arc").setAttribute("stroke-dashoffset", 100 - score);
  updateMeter(byId("meter"), result);
}

function updateBreakdown(result, prefix = "") {
  const empty = !result.length;
  for (const key of ["length", "upper", "lower", "numbers", "special"]) {
    byId(prefix + key).textContent = result[key];
  }
  byId(prefix + "repeated").textContent = empty ? "—" : result.repeated;
  showCheck(prefix + "common", result.common, "Match", empty);
  showCheck(prefix + "dictionary", result.wordCount > 0, String(result.wordCount), empty);
  showCheck(prefix + "patterns", result.patterns.length > 0, result.patterns.join(", "), empty);
  const tips = empty ? [
    "Try a fictional sample to see what makes it easier to guess.",
    "Start with 16 or more characters or use a long passphrase.",
  ] : result.tips;
  byId(prefix + "tips").replaceChildren(...tips.map(tip => {
    const li = document.createElement("li");
    li.textContent = tip;
    return li;
  }));
}

function update() {
  // Reject oversized pastes before normalizing or allocating analysis buffers.
  // Never score a truncated sample.
  const tooLong = sample.value.length > 131072;
  if (tooLong) sample.value = "";
  byId("limit-error").hidden = !tooLong;
  const result = analyze(sample.value);
  const empty = result.length === 0;
  clear.disabled = visibility.disabled = empty;
  if (empty) reveal(sample, visibility, false);

  updateScore(result);
  updateBreakdown(result);
  byId("otherLetters").textContent = result.otherLetters;
  byId("otherLetters").parentElement.hidden = !result.otherLetters;
  byId("warning").hidden = !result.common;
  const patternWarning = byId("pattern-warning");
  patternWarning.hidden = result.common || !result.patterns.length;
  patternWarning.querySelector("span").textContent = patternWarning.hidden ? ""
    : "Predictable patterns found — " + result.patterns.join(", ").toLowerCase() + ".";

  let count = 0;
  for (const rule of rules) {
    const key = rule.dataset.rule;
    const met = result[key] >= (key === "length" ? 16 : 1);
    rule.classList.toggle("met", met);
    if (met) count++;
    rule.querySelector(".sr-only").textContent = met ? "Met" : "Not met";
  }
  byId("met-count").textContent = count + "/" + rules.length;
}

function reset() {
  sample.value = "";
  update();
}

sample.addEventListener("input", update);
// Revealed text must not become a draggable link or a search in another tab.
for (const field of document.querySelectorAll(".field input")) {
  field.addEventListener("dragstart", event => event.preventDefault());
}
visibility.addEventListener("click", () => reveal(sample, visibility, sample.type === "password"));
clear.addEventListener("click", () => {
  reset();
  sample.focus();
});

// The read-only field holds the current result. Keep no second copy or history.
const generated = byId("generated-password");
const revealGenerated = byId("reveal-generated");
const lengthSlider = byId("password-length");
const groups = document.querySelectorAll("[data-group]");
const configError = byId("config-error");
const copy = byId("copy");
const copyStatus = byId("copy-status");
const details = byId("generated-analysis");
const analyzeButton = byId("analyze-generated");
let revision = 0;
let copyTimer;

function resetCopyFeedback() {
  clearTimeout(copyTimer);
  copy.classList.remove("copied");
  copy.querySelector("span").textContent = "Copy password";
  copyStatus.classList.remove("error");
  copyStatus.textContent = "";
}

function displayDetails(open) {
  details.hidden = !open;
  analyzeButton.setAttribute("aria-expanded", String(open));
  analyzeButton.querySelector("span").textContent = open ? "Hide analysis" : "Analyze password";
}

function displayGenerated(value) {
  revision++;
  resetCopyFeedback();
  reveal(generated, revealGenerated, false);
  generated.value = value;
  for (const button of [revealGenerated, copy, analyzeButton, byId("clear-generated"), byId("regenerate")]) {
    button.disabled = !value;
  }
  if (!value) displayDetails(false);
  const result = analyze(value);
  document.querySelector(".generated").dataset.level = result.level || "empty";
  byId("generated-rating").textContent = value ? result.level + " · " + result.score + "/100" : "Awaiting password";
  byId("generated-entropy").textContent = value ? result.entropy + " bits" : "—";
  updateMeter(byId("generated-meter"), result);
  updateBreakdown(result, "generated-");
}

function readSettings() {
  const options = {
    length: lengthSlider.valueAsNumber,
    excludeAmbiguous: byId("exclude-ambiguous").checked,
  };
  for (const box of groups) options[box.dataset.group] = box.checked;
  return options;
}

function settingsChanged() {
  if (generated.value) displayGenerated("");
  byId("length-value").value = lengthSlider.value;
  lengthSlider.style.setProperty("--position", (lengthSlider.valueAsNumber - 8) / 120 * 100 + "%");
  const valid = Array.from(groups).some(box => box.checked);
  byId("generate").disabled = !valid;
  configError.hidden = valid;
  configError.textContent = valid ? "" : "Select at least one character group.";
}

function generate() {
  let password;
  try {
    password = generatePassword(readSettings());
  } catch {
    displayGenerated("");
    configError.hidden = false;
    configError.textContent = "Generation failed. Check the settings and use a browser with Web Crypto.";
    return;
  }
  configError.hidden = true;
  displayGenerated(password);
  // Keep the copy and reveal controls in view when the panels stack.
  generated.closest(".generated").scrollIntoView({ block: "nearest" });
}

document.querySelector(".settings").addEventListener("input", settingsChanged);
byId("generate").addEventListener("click", generate);
byId("regenerate").addEventListener("click", generate);
byId("clear-generated").addEventListener("click", () => {
  displayGenerated("");
  byId("generate").focus();
});
revealGenerated.addEventListener("click", () => {
  reveal(generated, revealGenerated, generated.type === "password");
});
analyzeButton.addEventListener("click", () => {
  displayDetails(details.hidden);
  if (!details.hidden) details.scrollIntoView({ block: "nearest" });
});
copy.addEventListener("click", async () => {
  if (!generated.value) return;
  // A late clipboard response must never confirm a new or cleared password.
  const copiedRevision = revision;
  copy.disabled = true;
  resetCopyFeedback();
  copyStatus.textContent = "Copying…";
  try {
    await navigator.clipboard.writeText(generated.value);
    if (revision === copiedRevision) {
      copy.classList.add("copied");
      copy.querySelector("span").textContent = "Copied";
      copyStatus.textContent = "Copied to clipboard.";
      copyTimer = setTimeout(resetCopyFeedback, 2800);
    }
  } catch {
    if (revision === copiedRevision) {
      copyStatus.classList.add("error");
      copyStatus.textContent = "Copy unavailable. Check clipboard permissions or select the password manually.";
    }
  } finally {
    if (revision === copiedRevision) copy.disabled = false;
  }
});

function maskFields() {
  reveal(sample, visibility, false);
  reveal(generated, revealGenerated, false);
}
function resetPage() {
  reset();
  displayGenerated("");
  settingsChanged();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) maskFields();
});
window.addEventListener("blur", maskFields);
window.addEventListener("pagehide", resetPage);
window.addEventListener("pageshow", event => {
  if (event.persisted) resetPage();
});
resetPage();
byId("loading").hidden = true;
sample.disabled = false;

function switchTool(tool) {
  maskFields();
  closeHelp();
  for (const button of document.querySelectorAll("nav button")) {
    const panel = byId(button.getAttribute("aria-controls"));
    panel.hidden = panel.id !== tool;
    if (panel.hidden) button.removeAttribute("aria-current");
    else button.setAttribute("aria-current", "page");
  }
  byId(tool).querySelector("h2").focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
byId("nav-analyzer").addEventListener("click", () => switchTool("analyzer"));
byId("nav-generator").addEventListener("click", () => switchTool("generator"));
byId("to-generator").addEventListener("click", () => switchTool("generator"));
byId("back").addEventListener("click", () => switchTool("analyzer"));

const architecture = byId("architecture");
byId("open-architecture").addEventListener("click", () => {
  maskFields();
  closeHelp();
  architecture.showModal();
});
byId("close-architecture").addEventListener("click", () => architecture.close());

// Hover, keyboard focus and tap all expose the same explanatory text.
let currentHelp;
function closeHelp() {
  if (!currentHelp) return;
  currentHelp.querySelector("button").setAttribute("aria-expanded", "false");
  currentHelp.querySelector('[role="tooltip"]').hidden = true;
  currentHelp = null;
}
function openHelp(help) {
  if (help === currentHelp) return;
  closeHelp();
  currentHelp = help;
  help.querySelector("button").setAttribute("aria-expanded", "true");
  const tooltip = help.querySelector('[role="tooltip"]');
  tooltip.hidden = false;
  tooltip.style.removeProperty("--shift");
  help.classList.toggle("below", help.getBoundingClientRect().top < tooltip.offsetHeight + 8);
  const box = tooltip.getBoundingClientRect();
  const shift = Math.max(12 - box.left, Math.min(0, document.documentElement.clientWidth - box.right - 12));
  tooltip.style.setProperty("--shift", shift + "px");
}
window.addEventListener("resize", closeHelp);
for (const help of document.querySelectorAll(".help")) {
  const button = help.querySelector("button");
  help.addEventListener("pointerenter", event => {
    if (event.pointerType === "mouse") openHelp(help);
  });
  help.addEventListener("pointerleave", event => {
    if (event.pointerType === "mouse" && currentHelp === help && !button.matches(":focus-visible")) closeHelp();
  });
  button.addEventListener("focus", () => {
    if (button.matches(":focus-visible")) openHelp(help);
  });
  button.addEventListener("blur", () => {
    if (currentHelp === help) closeHelp();
  });
  button.addEventListener("click", event => {
    if (event.pointerType === "touch" && currentHelp === help) closeHelp();
    else openHelp(help);
  });
}
document.addEventListener("pointerdown", event => {
  if (!currentHelp?.contains(event.target)) closeHelp();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeHelp();
});
