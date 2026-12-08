// รายชื่อเริ่มต้น
const DEFAULT_ITEMS = [
    { id: '1', name: 'สมชาย', weight: 1 },
    { id: '2', name: 'สมหญิง', weight: 1 },
    { id: '3', name: 'วิชัย', weight: 1 },
    { id: '4', name: 'นภา', weight: 1 },
    { id: '5', name: 'กิตติ', weight: 1 },
    { id: '6', name: 'แพรวา', weight: 1 }
];

// ชุดสีสำหรับช่องวงล้อ (ดูเป็นธรรมชาติและสมดุล)
const SLICE_COLORS = [
    '#4f46e5', '#0ea5e9', '#10b981', '#f59e0b',
    '#ec4899', '#8b5cf6', '#14b8a6', '#f97316',
    '#6366f1', '#06b6d4', '#84cc16', '#e11d48'
];

// State ของแอปพลิเคชัน
let items = [];
let history = [];
let currentRotation = 0; // หน่วยเป็นองศา
let isSpinning = false;
let forcedWinnerId = ''; // เก็บ ID ผู้ชนะที่ถูกล็อกผลในรอบถัดไป
let lastWinnerId = null;

// DOM Elements
const wheelCanvas = document.getElementById('wheelCanvas');
const ctx = wheelCanvas.getContext('2d');
const spinBtn = document.getElementById('spinBtn');
const nameInput = document.getElementById('nameInput');
const addBtn = document.getElementById('addBtn');
const nameList = document.getElementById('nameList');
const nameCount = document.getElementById('nameCount');
const shuffleBtn = document.getElementById('shuffleBtn');
const clearBtn = document.getElementById('clearBtn');

// Bulk Input Elements
const toggleBulkBtn = document.getElementById('toggleBulkBtn');
const bulkInputArea = document.getElementById('bulkInputArea');
const bulkTextarea = document.getElementById('bulkTextarea');
const applyBulkBtn = document.getElementById('applyBulkBtn');
const cancelBulkBtn = document.getElementById('cancelBulkBtn');

// History Elements
const historyList = document.getElementById('historyList');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

// Winner Modal Elements
const winnerModal = document.getElementById('winnerModal');
const winnerNameEl = document.getElementById('winnerName');
const closeWinnerBtn = document.getElementById('closeWinnerBtn');
const removeWinnerBtn = document.getElementById('removeWinnerBtn');

// Secret Modal Elements
const secretModal = document.getElementById('secretModal');
const secretBackdrop = document.getElementById('secretBackdrop');
const closeSecretBtn = document.getElementById('closeSecretBtn');
const saveSecretBtn = document.getElementById('saveSecretBtn');
const secretTableBody = document.getElementById('secretTableBody');
const forceWinnerSelect = document.getElementById('forceWinnerSelect');
const resetWeightsBtn = document.getElementById('resetWeightsBtn');
const secretTrigger = document.getElementById('secretTrigger');

// Audio Context สำหรับเสียงติ๊กตอนหมุน
let audioCtx = null;

function playTickSound() {
    try {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume();
        }
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(650, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(180, audioCtx.currentTime + 0.04);
        gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.04);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.045);
    } catch (e) {
        // ข้ามหากเบราว์เซอร์บล็อกเสียง
    }
}

function playWinSound() {
    try {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        }
        const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
        notes.forEach((freq, idx) => {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, audioCtx.currentTime + idx * 0.1);
            gain.gain.setValueAtTime(0.18, audioCtx.currentTime + idx * 0.1);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + idx * 0.1 + 0.35);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start(audioCtx.currentTime + idx * 0.1);
            osc.stop(audioCtx.currentTime + idx * 0.1 + 0.36);
        });
    } catch (e) {}
}

// โหลดข้อมูลจาก LocalStorage
function loadState() {
    const savedItems = localStorage.getItem('lucky_wheel_items_v1');
    const savedHistory = localStorage.getItem('lucky_wheel_history_v1');
    if (savedItems) {
        try {
            items = JSON.parse(savedItems);
        } catch {
            items = [...DEFAULT_ITEMS];
        }
    } else {
        items = [...DEFAULT_ITEMS];
    }

    if (savedHistory) {
        try {
            history = JSON.parse(savedHistory);
        } catch {
            history = [];
        }
    }
}

function saveState() {
    localStorage.setItem('lucky_wheel_items_v1', JSON.stringify(items));
    localStorage.setItem('lucky_wheel_history_v1', JSON.stringify(history));
}

// วาดวงล้อบน Canvas (ขนาดช่องแต่ละช่องเท่ากันเสมอ เพื่อความแนบเนียน)
function drawWheel() {
    const width = wheelCanvas.width;
    const height = wheelCanvas.height;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = width / 2 - 10;

    ctx.clearRect(0, 0, width, height);

    if (items.length === 0) {
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#e2e8f0';
        ctx.fill();
        ctx.fillStyle = '#64748b';
        ctx.font = '500 20px Prompt, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('กรุณาเพิ่มรายชื่อ', centerX, centerY);
        return;
    }

    const sliceAngle = (Math.PI * 2) / items.length;
    const startOffset = (currentRotation * Math.PI) / 180;

    items.forEach((item, index) => {
        const startAngle = startOffset + index * sliceAngle;
        const endAngle = startAngle + sliceAngle;

        // วาดพื้นหลังช่อง
        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, radius, startAngle, endAngle);
        ctx.closePath();
        ctx.fillStyle = SLICE_COLORS[index % SLICE_COLORS.length];
        ctx.fill();

        // เส้นขอบระหว่างช่อง
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();

        // วาดข้อความชื่อ
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(startAngle + sliceAngle / 2);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';

        // ปรับขนาดฟอนต์ตามจำนวนรายชื่อ
        const fontSize = items.length > 16 ? 13 : items.length > 10 ? 15 : 18;
        ctx.font = `600 ${fontSize}px Prompt, sans-serif`;

        const maxTextWidth = radius - 65;
        let displayText = item.name;
        if (ctx.measureText(displayText).width > maxTextWidth) {
            while (displayText.length > 1 && ctx.measureText(displayText + '...').width > maxTextWidth) {
                displayText = displayText.slice(0, -1);
            }
            displayText += '...';
        }

        ctx.fillText(displayText, radius - 22, 0);
        ctx.restore();
    });

    // ขอบนอกสุดของวงล้อ
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
}

// แสดงรายการชื่อฝั่งขวา (แสดงเฉพาะชื่อ ไม่แสดงเรท)
function renderNameList() {
    nameCount.textContent = items.length;
    nameList.innerHTML = '';

    items.forEach((item, index) => {
        const li = document.createElement('li');
        li.className = 'name-item';

        const left = document.createElement('div');
        left.className = 'name-item-left';

        const dot = document.createElement('span');
        dot.className = 'color-dot';
        dot.style.backgroundColor = SLICE_COLORS[index % SLICE_COLORS.length];

        const span = document.createElement('span');
        span.className = 'name-text';
        span.textContent = item.name;

        left.appendChild(dot);
        left.appendChild(span);

        const delBtn = document.createElement('button');
        delBtn.className = 'delete-item-btn';
        delBtn.innerHTML = '&times;';
        delBtn.title = 'ลบชื่อนี้';
        delBtn.onclick = () => removeItem(item.id);

        li.appendChild(left);
        li.appendChild(delBtn);
        nameList.appendChild(li);
    });
}

function renderHistory() {
    historyList.innerHTML = '';
    if (history.length === 0) {
        historyList.innerHTML = '<li class="empty-history">ยังไม่มีประวัติการสุ่ม</li>';
        return;
    }

    history.forEach((entry) => {
        const li = document.createElement('li');
        li.className = 'history-item';
        li.innerHTML = `
            <strong>${escapeHtml(entry.name)}</strong>
            <span class="history-time">${entry.time}</span>
        `;
        historyList.appendChild(li);
    });
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// จัดการรายชื่อ
function addItem(name) {
    const trimmed = name.trim();
    if (!trimmed) return;
    items.push({
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        name: trimmed,
        weight: 1
    });
    saveState();
    renderNameList();
    drawWheel();
}

function removeItem(id) {
    if (isSpinning) return;
    items = items.filter((item) => item.id !== id);
    if (forcedWinnerId === id) {
        forcedWinnerId = '';
    }
    saveState();
    renderNameList();
    drawWheel();
}

// คำนวณผู้ชนะตาม Weight หรือ Force Winner
function pickWinnerIndex() {
    // 1. ตรวจสอบว่ามีการล็อกผลรอบถัดไปหรือไม่
    if (forcedWinnerId) {
        const forcedIdx = items.findIndex((i) => i.id === forcedWinnerId);
        forcedWinnerId = ''; // รีเซ็ตหลังใช้งาน 1 ครั้ง
        if (forcedIdx !== -1) {
            return forcedIdx;
        }
    }

    // 2. สุ่มแบบถ่วงน้ำหนัก (Weighted Random)
    const totalWeight = items.reduce((sum, item) => sum + Math.max(0, Number(item.weight) || 0), 0);

    // กรณีตั้ง weight เป็น 0 ทั้งหมด ให้สุ่มแบบเท่ากัน
    if (totalWeight <= 0) {
        return Math.floor(Math.random() * items.length);
    }

    let random = Math.random() * totalWeight;
    for (let i = 0; i < items.length; i++) {
        const w = Math.max(0, Number(items[i].weight) || 0);
        if (random < w) {
            return i;
        }
        random -= w;
    }
    return items.length - 1;
}

// เริ่มหมุนวงล้อ
function spinWheel() {
    if (isSpinning || items.length < 2) {
        if (items.length < 2) {
            alert('กรุณามีรายชื่ออย่างน้อย 2 ชื่อเพื่อเริ่มสุ่มครับ');
        }
        return;
    }

    isSpinning = true;
    spinBtn.disabled = true;

    const winnerIndex = pickWinnerIndex();
    const sliceDeg = 360 / items.length;

    // เข็มชี้อยู่ด้านบนสุด (ตำแหน่ง 270 องศาในระบบพิกัด Canvas)
    // สุ่มตำแหน่งตกภายในช่องของผู้ชนะ (เว้นขอบช่องข้างละ 15% เพื่อไม่ให้ก้ำกึ่งเส้นแบ่ง)
    const randomOffsetInSlice = (0.15 + Math.random() * 0.7) * sliceDeg;
    const targetSliceAngle = winnerIndex * sliceDeg + randomOffsetInSlice;

    // คำนวณมุมปลายทางที่ทำให้ targetSliceAngle มาหยุดที่ 270 องศา
    let desiredMod = (270 - targetSliceAngle) % 360;
    if (desiredMod < 0) desiredMod += 360;

    const currentMod = ((currentRotation % 360) + 360) % 360;
    let delta = desiredMod - currentMod;
    if (delta <= 0) delta += 360;

    // หมุนเพิ่มอีก 6-8 รอบเต็มเพื่อความสมจริง
    const extraSpins = (6 + Math.floor(Math.random() * 3)) * 360;
    const totalDelta = extraSpins + delta;

    const startRotation = currentRotation;
    const duration = 4800; // 4.8 วินาที
    const startTime = performance.now();
    let lastSlicePassed = -1;

    function animate(now) {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);

        // Ease-out quintic
        const easeOut = 1 - Math.pow(1 - progress, 4);
        currentRotation = startRotation + totalDelta * easeOut;

        // เล่นเสียงติ๊กทุกครั้งที่เข็มผ่านเส้นแบ่งช่อง
        const currentSlice = Math.floor(((currentRotation % 360) + 360) % 360 / sliceDeg);
        if (currentSlice !== lastSlicePassed) {
            playTickSound();
            lastSlicePassed = currentSlice;
        }

        drawWheel();

        if (progress < 1) {
            requestAnimationFrame(animate);
        } else {
            isSpinning = false;
            spinBtn.disabled = false;
            onSpinComplete(items[winnerIndex]);
        }
    }

    requestAnimationFrame(animate);
}

function onSpinComplete(winner) {
    playWinSound();
    launchConfetti();

    lastWinnerId = winner.id;
    winnerNameEl.textContent = winner.name;
    winnerModal.classList.remove('hidden');

    // บันทึกประวัติ
    const now = new Date();
    const timeStr = now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    history.unshift({ name: winner.name, time: timeStr });
    if (history.length > 30) history.pop();
    saveState();
    renderHistory();
}

// ==========================================
// ระบบลับสำหรับปรับเรท (Secret Rate Controller)
// ==========================================
function openSecretModal() {
    renderSecretTable();
    secretModal.classList.remove('hidden');
}

function closeSecretModal() {
    secretModal.classList.add('hidden');
}

function renderSecretTable() {
    // อัปเดต Dropdown ล็อกผล
    forceWinnerSelect.innerHTML = '<option value="">-- สุ่มตามเรทปกติ (ไม่ล็อก) --</option>';
    items.forEach((item) => {
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = item.name;
        if (item.id === forcedWinnerId) opt.selected = true;
        forceWinnerSelect.appendChild(opt);
    });

    // คำนวณผลรวมน้ำหนัก
    const totalWeight = items.reduce((sum, item) => sum + Math.max(0, Number(item.weight) || 0), 0);

    secretTableBody.innerHTML = '';
    items.forEach((item) => {
        const tr = document.createElement('tr');
        const w = Math.max(0, Number(item.weight) || 0);
        const prob = totalWeight > 0 ? ((w / totalWeight) * 100).toFixed(1) : (100 / items.length).toFixed(1);

        tr.innerHTML = `
            <td>${escapeHtml(item.name)}</td>
            <td>
                <input type="number" class="weight-input" min="0" step="1" value="${w}" data-id="${item.id}">
            </td>
            <td class="prob-cell" id="prob-${item.id}">${prob}%</td>
        `;
        secretTableBody.appendChild(tr);
    });

    // อัปเดตเปอร์เซ็นต์แบบเรียลไทม์เมื่อพิมพ์ตัวเลข
    secretTableBody.querySelectorAll('.weight-input').forEach((input) => {
        input.addEventListener('input', () => {
            const id = input.dataset.id;
            const val = Math.max(0, Number(input.value) || 0);
            const target = items.find((i) => i.id === id);
            if (target) target.weight = val;
            updateProbabilitiesDisplay();
            saveState();
        });
    });
}

function updateProbabilitiesDisplay() {
    const totalWeight = items.reduce((sum, item) => sum + Math.max(0, Number(item.weight) || 0), 0);
    items.forEach((item) => {
        const cell = document.getElementById(`prob-${item.id}`);
        if (cell) {
            const w = Math.max(0, Number(item.weight) || 0);
            const prob = totalWeight > 0 ? ((w / totalWeight) * 100).toFixed(1) : (100 / items.length).toFixed(1);
            cell.textContent = `${prob}%`;
        }
    });
}

// คีย์ลัดเปิดระบบลับ: Alt + S หรือ Ctrl + Shift + S
document.addEventListener('keydown', (e) => {
    if ((e.altKey && e.code === 'KeyS') || (e.ctrlKey && e.shiftKey && e.code === 'KeyS')) {
        e.preventDefault();
        if (secretModal.classList.contains('hidden')) {
            openSecretModal();
        } else {
            closeSecretModal();
        }
    } else if (e.key === 'Escape') {
        closeSecretModal();
        winnerModal.classList.add('hidden');
    }
});

// แตะ/คลิกที่ v1.0 มุมขวาล่าง 3 ครั้งติดกันเพื่อเปิดระบบลับ (รองรับมือถือ)
let tapCount = 0;
let tapTimer = null;
secretTrigger.addEventListener('click', () => {
    tapCount++;
    clearTimeout(tapTimer);
    if (tapCount >= 3) {
        tapCount = 0;
        openSecretModal();
    } else {
        tapTimer = setTimeout(() => {
            tapCount = 0;
        }, 700);
    }
});

forceWinnerSelect.addEventListener('change', (e) => {
    forcedWinnerId = e.target.value;
});

resetWeightsBtn.addEventListener('click', () => {
    items.forEach((item) => (item.weight = 1));
    forcedWinnerId = '';
    saveState();
    renderSecretTable();
});

closeSecretBtn.addEventListener('click', closeSecretModal);
saveSecretBtn.addEventListener('click', closeSecretModal);
secretBackdrop.addEventListener('click', closeSecretModal);

// Event Listeners ทั่วไป
spinBtn.addEventListener('click', spinWheel);

addBtn.addEventListener('click', () => {
    addItem(nameInput.value);
    nameInput.value = '';
    nameInput.focus();
});

nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        addItem(nameInput.value);
        nameInput.value = '';
    }
});

shuffleBtn.addEventListener('click', () => {
    if (isSpinning) return;
    for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
    }
    saveState();
    renderNameList();
    drawWheel();
});

clearBtn.addEventListener('click', () => {
    if (isSpinning) return;
    if (confirm('ต้องการล้างรายชื่อทั้งหมดใช่หรือไม่?')) {
        items = [];
        forcedWinnerId = '';
        saveState();
        renderNameList();
        drawWheel();
    }
});

toggleBulkBtn.addEventListener('click', () => {
    bulkInputArea.classList.toggle('hidden');
});

cancelBulkBtn.addEventListener('click', () => {
    bulkInputArea.classList.add('hidden');
    bulkTextarea.value = '';
});

applyBulkBtn.addEventListener('click', () => {
    const lines = bulkTextarea.value.split(/\r?\n/);
    lines.forEach((line) => {
        if (line.trim()) addItem(line);
    });
    bulkTextarea.value = '';
    bulkInputArea.classList.add('hidden');
});

clearHistoryBtn.addEventListener('click', () => {
    history = [];
    saveState();
    renderHistory();
});

closeWinnerBtn.addEventListener('click', () => {
    winnerModal.classList.add('hidden');
});

removeWinnerBtn.addEventListener('click', () => {
    if (lastWinnerId) {
        removeItem(lastWinnerId);
    }
    winnerModal.classList.add('hidden');
});

// เอฟเฟกต์พลุกระดาษ (Confetti)
function launchConfetti() {
    const canvas = document.getElementById('confettiCanvas');
    const cCtx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const pieces = Array.from({ length: 90 }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height - canvas.height,
        size: Math.random() * 8 + 4,
        color: SLICE_COLORS[Math.floor(Math.random() * SLICE_COLORS.length)],
        speedY: Math.random() * 4 + 2,
        speedX: Math.random() * 2 - 1,
        rotation: Math.random() * 360
    }));

    let frame = 0;
    function drawConfetti() {
        cCtx.clearRect(0, 0, canvas.width, canvas.height);
        pieces.forEach((p) => {
            p.y += p.speedY;
            p.x += p.speedX;
            p.rotation += 4;
            cCtx.save();
            cCtx.translate(p.x, p.y);
            cCtx.rotate((p.rotation * Math.PI) / 180);
            cCtx.fillStyle = p.color;
            cCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
            cCtx.restore();
        });
        frame++;
        if (frame < 140) {
            requestAnimationFrame(drawConfetti);
        } else {
            cCtx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }
    drawConfetti();
}

// เริ่มต้นทำงาน
loadState();
renderNameList();
renderHistory();
drawWheel();
