/* ══════════════════════════════════════════════
   FaceAttend — app.js
   Full functionality: camera capture, upload,
   face recognition, attendance, export
══════════════════════════════════════════════ */

const API = "http://127.0.0.1:5000";

// ── Auth guard ────────────────────────────────────────
const teacherRaw = localStorage.getItem('fa_teacher');
if (!teacherRaw) {
  window.location.href = 'auth.html';
}
const teacher = JSON.parse(teacherRaw || '{}');

// Show teacher info in topbar
document.getElementById('teacher-name-display').textContent = teacher.name || 'Teacher';
document.getElementById('teacher-avatar').textContent = (teacher.name || 'T').slice(0,1).toUpperCase();

function doLogout() {
  if (confirm('Log out of FaceAttend?')) {
    localStorage.removeItem('fa_teacher');
    window.location.href = 'auth.html';
  }
}

// ── State ────────────────────────────────────
let students = JSON.parse(localStorage.getItem("fa_students") || "[]");
let classImageFile  = null;
let capturedDataURL = null;   // student photo (camera or upload)
let classDataURL    = null;   // class image data url for canvas
let lastResult      = null;

let camStream       = null;   // student camera stream
let classCamStream  = null;   // class camera stream
let captureMode     = "camera"; // "camera" | "upload"
let classCaptureMode= "upload"; // "upload" | "camera"

// ── DOM ──────────────────────────────────────
const $ = id => document.getElementById(id);

// NAV
const navBtns     = document.querySelectorAll(".nav-btn");
const pages       = document.querySelectorAll(".page");
const topbarTitle = $("topbar-title");

// BACKEND STATUS
const backendStatusText = $("backend-status-text");
const backendPill       = $("backend-pill");
const pillLabel         = $("pill-label");

// NOTIFICATIONS
const notifZone = $("notif-zone");

// KPI
const kpiTotal   = $("kpi-total");
const kpiPresent = $("kpi-present");
const kpiAbsent  = $("kpi-absent");
const kpiRate    = $("kpi-rate");

// CAMERA (student)
const camVideo      = $("camera-video");
const camCanvas     = $("camera-canvas");
const startCamBtn   = $("start-cam-btn");
const captureBtn    = $("capture-btn");
const retakeBtn     = $("retake-btn");
const capturedPreview = $("captured-preview");
const camStatus     = $("camera-status");

// UPLOAD (student)
const regFileInput    = $("reg-file-input");
const regDropzone     = $("reg-dropzone");
const uploadPreview   = $("upload-preview");

// TABS
const tabCamera = $("tab-camera");
const tabUpload = $("tab-upload");
const cameraPanel = $("camera-panel");
const uploadPanel = $("upload-panel");

// FORM
const rollInput    = $("roll-input");
const nameInput    = $("name-input");
const registerBtn  = $("register-btn");

// ENROLLED
const enrolledCountBadge = $("enrolled-count-badge");
const navCount           = $("nav-count");
const navTotal           = $("nav-total");
const enrolledMiniList   = $("enrolled-mini-list");
const clearAllBtn        = $("clear-all-btn");

// CLASS CAMERA
const classVideo       = $("class-video");
const classCanvas      = $("class-canvas");
const startClassCamBtn = $("start-class-cam-btn");
const captureClassBtn  = $("capture-class-btn");
const retakeClassBtn   = $("retake-class-btn");

// CLASS TABS
const classTabUpload = $("class-tab-upload");
const classTabCamera = $("class-tab-camera");
const classUploadPanel = $("class-upload-panel");
const classCameraPanel = $("class-camera-panel");

// CLASS UPLOAD
const classFileInput = $("class-file-input");
const classDropzone  = $("class-dropzone");
const classPreview   = $("class-preview");

// PROCESS
const processBtn     = $("process-btn");
const processLabel   = $("process-label");
const processSpinner = $("process-spinner");
const processIcon    = $("process-icon");

// DASHBOARD
const canvasPlaceholder = $("canvas-placeholder");
const resultCanvas      = $("result-canvas");
const attendanceList    = $("attendance-list");
const fullAttendanceList= $("full-attendance-list");

// EXPORT
const exportBtn = $("export-btn");

// TIME
const timeDisplay = $("time-display");

// ── Time clock ───────────────────────────────
function updateTime() {
  const now = new Date();
  timeDisplay.textContent = now.toLocaleTimeString("en-GB", { hour12: false });
}
setInterval(updateTime, 1000);
updateTime();

// ── Background particle canvas ───────────────
(function initBG() {
  const canvas = $("bg-canvas");
  const ctx = canvas.getContext("2d");
  let W, H, dots = [];

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  resize();
  window.addEventListener("resize", resize);

  for (let i = 0; i < 60; i++) {
    dots.push({
      x: Math.random() * 1920,
      y: Math.random() * 1080,
      r: Math.random() * 1.2 + .3,
      vx: (Math.random() - .5) * .15,
      vy: (Math.random() - .5) * .15,
      a: Math.random() * .4 + .1,
    });
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);
    dots.forEach(d => {
      d.x += d.vx; d.y += d.vy;
      if (d.x < 0) d.x = W; if (d.x > W) d.x = 0;
      if (d.y < 0) d.y = H; if (d.y > H) d.y = 0;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0,255,200,${d.a})`;
      ctx.fill();
    });
    // draw connections
    for (let i = 0; i < dots.length; i++) {
      for (let j = i + 1; j < dots.length; j++) {
        const dx = dots[i].x - dots[j].x;
        const dy = dots[i].y - dots[j].y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 120) {
          ctx.beginPath();
          ctx.moveTo(dots[i].x, dots[i].y);
          ctx.lineTo(dots[j].x, dots[j].y);
          ctx.strokeStyle = `rgba(0,255,200,${0.08 * (1 - dist / 120)})`;
          ctx.lineWidth = .5;
          ctx.stroke();
        }
      }
    }
    requestAnimationFrame(draw);
  }
  draw();
})();

// ── Notifications ─────────────────────────────
function notify(msg, type = "info") {
  const icons = {
    success: `<svg viewBox="0 0 16 16" fill="none" width="14" height="14"><circle cx="8" cy="8" r="7" stroke="currentColor" stroke-width="1.3"/><path d="M5 8l2.5 2.5L11 6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
    error:   `<svg viewBox="0 0 16 16" fill="none" width="14" height="14"><circle cx="8" cy="8" r="7" stroke="currentColor" stroke-width="1.3"/><path d="M6 6l4 4M10 6l-4 4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>`,
    info:    `<svg viewBox="0 0 16 16" fill="none" width="14" height="14"><circle cx="8" cy="8" r="7" stroke="currentColor" stroke-width="1.3"/><path d="M8 7.5v4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><circle cx="8" cy="5.5" r=".8" fill="currentColor"/></svg>`,
  };
  const el = document.createElement("div");
  el.className = `notif ${type}`;
  el.innerHTML = (icons[type] || "") + msg;
  notifZone.appendChild(el);
  setTimeout(() => el.remove(), 5000);
}

// ── Backend ping ──────────────────────────────
async function ping() {
  try {
    const res = await fetch(API + "/ping", { signal: AbortSignal.timeout(3000) });
    const d = await res.json();
    if (d.status === "ok") {
      backendStatusText.textContent = "Backend online";
      backendPill.className = "backend-pill online";
      pillLabel.textContent = "ONLINE";
    }
  } catch {
    backendStatusText.textContent = "Backend offline";
    backendPill.className = "backend-pill offline";
    pillLabel.textContent = "OFFLINE";
  }
}
ping();
setInterval(ping, 8000);

// ── Navigation ────────────────────────────────
const titleMap = {
  dashboard:  "DASHBOARD",
  register:   "REGISTER",
  upload:     "UPLOAD",
  attendance: "ATTENDANCE",
};

navBtns.forEach(btn => {
  btn.addEventListener("click", () => {
    const sec = btn.dataset.section;
    navBtns.forEach(b => b.classList.remove("active"));
    pages.forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    $("section-" + sec).classList.add("active");
    topbarTitle.textContent = titleMap[sec] || sec.toUpperCase();
    if (sec === "dashboard")  renderDashboard();
    if (sec === "register")   renderEnrolledList();
    if (sec === "attendance") renderFullAttendance();
  });
});

// ── localStorage ─────────────────────────────
function saveStudents() {
  localStorage.setItem("fa_students", JSON.stringify(students));
  updateCounts();
}

function updateCounts() {
  const n = students.length;
  navCount.textContent = n;
  navTotal.textContent = n;
  enrolledCountBadge.textContent = n;
  kpiTotal.textContent = n;
}

// ══════════════════════════════════════════════
//  STUDENT CAMERA
// ══════════════════════════════════════════════
async function startStudentCamera() {
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
    camVideo.srcObject = camStream;
    camVideo.style.display = "block";
    camCanvas.style.display = "none";
    capturedPreview.style.display = "none";
    startCamBtn.textContent = "Stop Camera";
    startCamBtn.onclick = stopStudentCamera;
    captureBtn.disabled = false;
    retakeBtn.style.display = "none";
    camStatus.textContent = "Live — position your face in the guide";
    capturedDataURL = null;
  } catch (e) {
    notify("Camera access denied: " + e.message, "error");
  }
}

function stopStudentCamera() {
  if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; }
  camVideo.srcObject = null;
  captureBtn.disabled = true;
  camStatus.textContent = "Camera off";
  startCamBtn.textContent = "Start Camera";
  startCamBtn.onclick = startStudentCamera;
}

function captureStudentPhoto() {
  if (!camStream) return;
  const w = camVideo.videoWidth, h = camVideo.videoHeight;
  camCanvas.width = w; camCanvas.height = h;
  const ctx = camCanvas.getContext("2d");
  ctx.save();
  ctx.translate(w, 0); ctx.scale(-1, 1);
  ctx.drawImage(camVideo, 0, 0);
  ctx.restore();
  capturedDataURL = camCanvas.toDataURL("image/jpeg", .92);
  capturedPreview.src = capturedDataURL;
  capturedPreview.style.display = "block";
  stopStudentCamera();
  retakeBtn.style.display = "flex";
  captureBtn.style.display = "none";
  startCamBtn.style.display = "none";
  camStatus.textContent = "Photo captured";
}

startCamBtn.addEventListener("click", startStudentCamera);
captureBtn.addEventListener("click", captureStudentPhoto);
retakeBtn.addEventListener("click", () => {
  capturedDataURL = null;
  capturedPreview.style.display = "none";
  retakeBtn.style.display = "none";
  captureBtn.style.display = "flex";
  startCamBtn.style.display = "flex";
  camStatus.textContent = "Camera off";
  startStudentCamera();
});

// ── Student upload tab ─────────────────────────
tabCamera.addEventListener("click", () => {
  tabCamera.classList.add("active"); tabUpload.classList.remove("active");
  cameraPanel.style.display = "flex"; uploadPanel.style.display = "none";
  captureMode = "camera";
  capturedDataURL = null;
  uploadPreview.style.display = "none";
});
tabUpload.addEventListener("click", () => {
  tabUpload.classList.add("active"); tabCamera.classList.remove("active");
  uploadPanel.style.display = "flex"; cameraPanel.style.display = "none";
  captureMode = "upload";
  stopStudentCamera();
});

regFileInput.addEventListener("change", () => {
  const f = regFileInput.files[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = e => {
    capturedDataURL = e.target.result;
    uploadPreview.src = e.target.result;
    uploadPreview.style.display = "block";
  };
  reader.readAsDataURL(f);
});

// drag-drop for student upload
regDropzone.addEventListener("dragover", e => { e.preventDefault(); });
regDropzone.addEventListener("drop", e => {
  e.preventDefault();
  const f = e.dataTransfer.files[0];
  if (f && f.type.startsWith("image/")) {
    const dt = new DataTransfer(); dt.items.add(f);
    regFileInput.files = dt.files;
    regFileInput.dispatchEvent(new Event("change"));
  }
});

// ── Register student ──────────────────────────
registerBtn.addEventListener("click", () => {
  const roll = rollInput.value.trim();
  const name = nameInput.value.trim();
  if (!roll) { notify("Enter a roll number first.", "error"); return; }
  if (!capturedDataURL) { notify("Capture or upload a student photo first.", "error"); return; }
  if (students.find(s => s.roll === roll)) { notify(`Roll ${roll} already registered.`, "error"); return; }

  students.push({ roll, name: name || roll, image: capturedDataURL });
  saveStudents();
  rollInput.value = ""; nameInput.value = "";
  capturedDataURL = null;
  capturedPreview.style.display = "none";
  uploadPreview.style.display = "none";
  retakeBtn.style.display = "none";
  captureBtn.style.display = "flex";
  startCamBtn.style.display = "flex";
  renderEnrolledList();
  notify(`Student ${roll} enrolled successfully.`, "success");
});

// ── Enrolled list ─────────────────────────────
function renderEnrolledList() {
  updateCounts();
  if (!students.length) {
    enrolledMiniList.innerHTML = `<div class="empty-state small"><p>No students yet</p></div>`;
    return;
  }
  enrolledMiniList.innerHTML = students.map((s, i) => `
    <div class="em-row">
      <span class="em-roll">${s.roll}</span>
      <span class="em-name">${s.name !== s.roll ? s.name : ""}</span>
      <button class="em-del" data-i="${i}">×</button>
    </div>
  `).join("");
  enrolledMiniList.querySelectorAll(".em-del").forEach(btn => {
    btn.addEventListener("click", () => {
      students.splice(+btn.dataset.i, 1);
      saveStudents();
      renderEnrolledList();
    });
  });
}

clearAllBtn.addEventListener("click", () => {
  if (!students.length) return;
  if (!confirm("Delete all enrolled students?")) return;
  students = []; saveStudents(); renderEnrolledList();
  notify("All students cleared.", "info");
});

// ══════════════════════════════════════════════
//  CLASS IMAGE CAMERA
// ══════════════════════════════════════════════
classTabUpload.addEventListener("click", () => {
  classTabUpload.classList.add("active"); classTabCamera.classList.remove("active");
  classUploadPanel.style.display = "block"; classCameraPanel.style.display = "none";
  classCaptureMode = "upload";
  stopClassCamera();
});
classTabCamera.addEventListener("click", () => {
  classTabCamera.classList.add("active"); classTabUpload.classList.remove("active");
  classCameraPanel.style.display = "block"; classUploadPanel.style.display = "none";
  classCaptureMode = "camera";
  classDataURL = null; classImageFile = null;
  classPreview.style.display = "none";
  processBtn.style.display = "none";
});

async function startClassCamera() {
  try {
    classCamStream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 }, audio: false });
    classVideo.srcObject = classCamStream;
    classVideo.style.display = "block";
    classCanvas.style.display = "none";
    startClassCamBtn.textContent = "Stop Camera";
    startClassCamBtn.onclick = stopClassCamera;
    captureClassBtn.disabled = false;
    retakeClassBtn.style.display = "none";
  } catch (e) {
    notify("Camera access denied: " + e.message, "error");
  }
}

function stopClassCamera() {
  if (classCamStream) { classCamStream.getTracks().forEach(t => t.stop()); classCamStream = null; }
  classVideo.srcObject = null;
  captureClassBtn.disabled = true;
  startClassCamBtn.textContent = "Start Camera";
  startClassCamBtn.onclick = startClassCamera;
}

function captureClassPhoto() {
  if (!classCamStream) return;
  const w = classVideo.videoWidth, h = classVideo.videoHeight;
  classCanvas.width = w; classCanvas.height = h;
  classCanvas.getContext("2d").drawImage(classVideo, 0, 0);
  classDataURL = classCanvas.toDataURL("image/jpeg", .95);
  // convert dataURL to File for FormData
  fetch(classDataURL).then(r => r.blob()).then(blob => {
    classImageFile = new File([blob], "class_capture.jpg", { type: "image/jpeg" });
  });
  classPreview.src = classDataURL;
  classPreview.style.display = "block";
  stopClassCamera();
  retakeClassBtn.style.display = "inline-flex";
  captureClassBtn.style.display = "none";
  startClassCamBtn.style.display = "none";
  processBtn.style.display = "flex";
  notify("Class photo captured.", "info");
}

startClassCamBtn.addEventListener("click", startClassCamera);
captureClassBtn.addEventListener("click", captureClassPhoto);
retakeClassBtn.addEventListener("click", () => {
  classImageFile = null; classDataURL = null;
  classPreview.style.display = "none";
  processBtn.style.display = "none";
  retakeClassBtn.style.display = "none";
  captureClassBtn.style.display = "flex";
  startClassCamBtn.style.display = "flex";
  startClassCamera();
});

// ── Class file upload ─────────────────────────
classFileInput.addEventListener("change", () => {
  const f = classFileInput.files[0];
  if (!f) return;
  loadClassFile(f);
});

function loadClassFile(f) {
  classImageFile = f;
  const reader = new FileReader();
  reader.onload = e => {
    classDataURL = e.target.result;
    classPreview.src = e.target.result;
    classPreview.style.display = "block";
    processBtn.style.display = "flex";
    notify("Class image loaded. Ready to process.", "info");
  };
  reader.readAsDataURL(f);
}

classDropzone.addEventListener("dragover", e => { e.preventDefault(); $("class-dropzone").querySelector(".bdz-inner").style.borderColor = "var(--cyan)"; });
classDropzone.addEventListener("dragleave", () => { $("class-dropzone").querySelector(".bdz-inner").style.borderColor = ""; });
classDropzone.addEventListener("drop", e => {
  e.preventDefault();
  $("class-dropzone").querySelector(".bdz-inner").style.borderColor = "";
  const f = e.dataTransfer.files[0];
  if (f && f.type.startsWith("image/")) loadClassFile(f);
});

// ── Process attendance ─────────────────────────
processBtn.addEventListener("click", async () => {
  if (!classImageFile) { notify("No class image loaded.", "error"); return; }
  if (!students.length) { notify("No students enrolled. Register students first.", "error"); return; }

  processLabel.textContent = "Processing…";
  processSpinner.style.display = "inline-block";
  processIcon.style.display = "none";
  processBtn.disabled = true;

  try {
    const fd = new FormData();
    fd.append("students", JSON.stringify(students.map(s => ({ roll: s.roll, image: s.image }))));
    fd.append("class_image", classImageFile, "class.jpg");

    const res = await fetch(API + "/process", { method: "POST", body: fd });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    if (data.error && !data.present.length) {
      notify("Backend: " + data.error, "error");
    } else {
      lastResult = data;
      renderDashboard();
      renderFullAttendance();
      notify(`Done! ${data.present.length}/${students.length} students present.`, "success");
      // Switch to dashboard
      navBtns.forEach(b => b.classList.remove("active"));
      pages.forEach(p => p.classList.remove("active"));
      document.querySelector('[data-section="dashboard"]').classList.add("active");
      $("section-dashboard").classList.add("active");
      topbarTitle.textContent = "DASHBOARD";
    }
  } catch (err) {
    notify("Connection failed: " + err.message, "error");
  } finally {
    processLabel.textContent = "Run Face Recognition";
    processSpinner.style.display = "none";
    processIcon.style.display = "block";
    processBtn.disabled = false;
  }
});

// ── Draw face boxes on canvas ─────────────────
function drawBoxes(imgSrc, boxes, presentRolls) {
  const img = new Image();
  img.onload = () => {
    resultCanvas.width  = img.width;
    resultCanvas.height = img.height;
    const ctx = resultCanvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    const lw = Math.max(2, img.width / 400);
    ctx.lineWidth = lw;
    ctx.font = `${Math.max(11, img.width / 60)}px "JetBrains Mono", monospace`;
    boxes.forEach(([top, right, bottom, left], idx) => {
      const isMatched = idx < presentRolls.length;
      ctx.strokeStyle = isMatched ? "#22d67a" : "#ff4d6d";
      ctx.strokeRect(left, top, right - left, bottom - top);
      // label bg
      const lh = Math.max(18, img.width / 45);
      ctx.fillStyle = isMatched ? "#22d67aCC" : "#ff4d6dCC";
      ctx.fillRect(left, top - lh, right - left, lh);
      ctx.fillStyle = "#000";
      if (isMatched) ctx.fillText(presentRolls[idx], left + 4, top - 4);
    });
    canvasPlaceholder.style.display = "none";
    resultCanvas.style.display = "block";
  };
  img.src = imgSrc;
}

// ── Render dashboard ──────────────────────────
function renderDashboard() {
  updateCounts();
  if (!lastResult) return;

  const total   = students.length;
  const present = lastResult.present.length;
  const absent  = total - present;
  const rate    = total ? Math.round((present / total) * 100) : 0;

  kpiPresent.textContent = present;
  kpiAbsent.textContent  = absent;
  kpiRate.textContent    = rate + "%";

  $("kpi-present-bar").style.width = (total ? (present / total) * 100 : 0) + "%";
  $("kpi-absent-bar").style.width  = (total ? (absent  / total) * 100 : 0) + "%";
  $("kpi-rate-bar").style.width    = rate + "%";

  if (classDataURL && lastResult.boxes && lastResult.boxes.length) {
    drawBoxes(classDataURL, lastResult.boxes, lastResult.present);
  }

  const absentRolls = students.filter(s => !lastResult.present.includes(s.roll));
  const presentStudents = students.filter(s => lastResult.present.includes(s.roll));

  const rows = [
    ...presentStudents.map(s => rowHTML(s, true)),
    ...absentRolls.map(s => rowHTML(s, false)),
  ];
  attendanceList.innerHTML = rows.join("") || `<div class="empty-state"><p>No data</p></div>`;
}

function rowHTML(s, isPresent) {
  const init = (s.name || s.roll).slice(0, 2).toUpperCase();
  const avClass = isPresent ? "pres" : "abs";
  const badge   = isPresent
    ? `<span class="status-badge pres">PRESENT</span>`
    : `<span class="status-badge abs">ABSENT</span>`;
  return `
    <div class="student-row">
      <div class="s-info">
        <div class="s-avatar ${avClass}">${init}</div>
        <div>
          <div class="s-name">${s.name || s.roll}</div>
          ${s.name !== s.roll ? `<div class="s-roll">${s.roll}</div>` : ""}
        </div>
      </div>
      ${badge}
    </div>`;
}

// ── Full attendance ───────────────────────────
function renderFullAttendance() {
  if (!lastResult) {
    fullAttendanceList.innerHTML = `<div class="empty-state"><p>Process a class image to generate report</p></div>`;
    return;
  }
  const presentStudents = students.filter(s => lastResult.present.includes(s.roll));
  const absentStudents  = students.filter(s => !lastResult.present.includes(s.roll));
  fullAttendanceList.innerHTML = [
    ...presentStudents.map(s => rowHTML(s, true)),
    ...absentStudents.map(s  => rowHTML(s, false)),
  ].join("") || `<div class="empty-state"><p>No data</p></div>`;
}

// ── Export CSV ────────────────────────────────
exportBtn.addEventListener("click", () => {
  if (!lastResult) { notify("No attendance data to export.", "error"); return; }
  const rows = [["Roll", "Name", "Status"]];
  students.forEach(s => {
    rows.push([s.roll, s.name || "", lastResult.present.includes(s.roll) ? "Present" : "Absent"]);
  });
  const csv = rows.map(r => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `attendance_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  notify("CSV exported.", "success");
});

// ── Init ──────────────────────────────────────
updateCounts();
renderEnrolledList();
