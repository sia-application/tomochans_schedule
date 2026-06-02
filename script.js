document.addEventListener('DOMContentLoaded', () => {
    // --- Service Worker Registration ---
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('./sw.js')
            .then(registration => {
                console.log('ServiceWorker registration successful with scope: ', registration.scope);
            })
            .catch(err => {
                console.log('ServiceWorker registration failed: ', err);
            });

        // Reload page when new service worker takes over
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            // Avoid infinite reload loops if not handled carefully, but generally safe for "update on open"
            // Using a flag or check might be safer but simple reload meets the requirement
            window.location.reload();
        });
    }

    // --- State ---
    let currentDate = new Date();
    let autoFillChain = localStorage.getItem('tomo_auto_fill_chain') === 'true';

    // Initialize schedule from storage
    // MIGRATION: Convert old string values to arrays if necessary
    let schedule = JSON.parse(localStorage.getItem('tomo_schedule') || '{}');
    let hasMigrated = false;
    Object.keys(schedule).forEach(key => {
        if (typeof schedule[key] === 'string') {
            schedule[key] = [schedule[key]];
            hasMigrated = true;
        }
    });
    if (hasMigrated) saveToStorage(); // Persist migration

    // --- DOM Elements ---
    const calendarGrid = document.getElementById('calendarGrid');
    const currentMonthYear = document.getElementById('currentMonthYear');
    const prevMonthBtn = document.getElementById('prevMonth');
    const nextMonthBtn = document.getElementById('nextMonth');
    const shiftBtns = document.querySelectorAll('.shift-btn'); // Sidebar (mostly for ref)
    const setCustomShiftBtn = document.getElementById('setCustomShift');
    const customShiftName = document.getElementById('customShiftName');
    const customShiftInput = document.getElementById('customShiftInput');
    const downloadCsvBtn = document.getElementById('downloadCsv');
    const clearAllBtn = document.getElementById('clearAll');
    const toast = document.getElementById('toast');
    const autoFillChainCheckbox = document.getElementById('autoFillChain');

    // --- Shift Options ---
    const shiftColors = {
        '日勤': '#ef4444', // Red 500
        '入り': '#f97316', // Orange 500
        '明け': '#a855f7', // Purple 500
        '休み': '#22c55e', // Green 500
        'custom': '#3b82f6', // Blue 500
        'default': '#e2e8f0'
    };

    // --- Initialization ---
    renderCalendar();

    // --- Event Listeners ---
    prevMonthBtn.addEventListener('click', () => {
        currentDate.setMonth(currentDate.getMonth() - 1);
        renderCalendar();
    });

    nextMonthBtn.addEventListener('click', () => {
        currentDate.setMonth(currentDate.getMonth() + 1);
        renderCalendar();
    });

    // Keeping sidebar listeners for compatibility
    shiftBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            shiftBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            if (btn.dataset.shift === 'custom') {
                customShiftInput.classList.remove('hidden');
            } else {
                customShiftInput.classList.add('hidden');
            }
        });
    });

    setCustomShiftBtn.addEventListener('click', () => {
        const val = customShiftName.value.trim();
        if (val) {
            showToast(`カスタムシフト「${val}」をセットしました (サイドバー)`);
        }
    });

    if (autoFillChainCheckbox) {
        autoFillChainCheckbox.checked = autoFillChain;
        autoFillChainCheckbox.addEventListener('change', (e) => {
            autoFillChain = e.target.checked;
            localStorage.setItem('tomo_auto_fill_chain', autoFillChain);
            showToast(autoFillChain ? '「入り」自動連動を有効にしました' : '「入り」自動連動を無効にしました');
        });
    }

    downloadCsvBtn.addEventListener('click', downloadCSV);

    clearAllBtn.addEventListener('click', () => {
        if (confirm('全ての予定を削除しますか？')) {
            Object.keys(schedule).forEach(key => delete schedule[key]);
            saveToStorage();
            renderCalendar();
            showToast('全てクリアしました');
        }
    });

    // --- Functions ---
    function renderCalendar() {
        calendarGrid.innerHTML = '';
        const year = currentDate.getFullYear();
        const month = currentDate.getMonth();

        currentMonthYear.textContent = `${year}年 ${month + 1}月`;

        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const weekDays = ['日', '月', '火', '水', '木', '金', '土'];

        for (let i = 1; i <= daysInMonth; i++) {
            const dateStr = `${year}/${String(month + 1).padStart(2, '0')}/${String(i).padStart(2, '0')}`;
            const dayObj = new Date(year, month, i);
            const dayOfWeekStr = weekDays[dayObj.getDay()];

            const dayDiv = createDayElement(i, false, false, dateStr, dayOfWeekStr);
            calendarGrid.appendChild(dayDiv);
        }
    }

    function createDayElement(num, isOtherMonth, isToday = false, dateStr = '', dayOfWeekStr = '') {
        const div = document.createElement('div');
        div.className = `day ${isOtherMonth ? 'other-month' : ''} ${isToday ? 'today' : ''}`;

        const numSpan = document.createElement('span');
        numSpan.className = 'day-number';
        numSpan.innerHTML = `${num} <span style="font-size: 0.9em; opacity: 0.7; margin-left: 8px;">(${dayOfWeekStr})</span>`;

        if (dayOfWeekStr === '土') numSpan.style.color = '#3b82f6';
        if (dayOfWeekStr === '日') numSpan.style.color = '#ef4444';

        div.appendChild(numSpan);

        if (!isOtherMonth) {
            const btnGroup = document.createElement('div');
            btnGroup.className = 'shift-button-group';

            // Ensure schedule[dateStr] is an array (or empty)
            const currentShifts = schedule[dateStr] || [];

            // 1. Standard Buttons
            const standardButtons = [
                { label: '日勤', value: '日勤' },
                { label: '入り', value: '入り' },
                { label: '明け', value: '明け' },
                { label: '休み', value: '休み' }
            ];

            standardButtons.forEach(btn => {
                const button = document.createElement('button');
                button.className = 'shift-button-item';
                button.textContent = btn.label;
                const color = shiftColors[btn.value] || shiftColors['default'];
                button.style.setProperty('--btn-color', color);

                if (currentShifts.includes(btn.value)) {
                    button.classList.add('active');
                }

                button.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (!schedule[dateStr]) schedule[dateStr] = [];

                    const isAdding = !schedule[dateStr].includes(btn.value);

                    if (schedule[dateStr].includes(btn.value)) {
                        schedule[dateStr] = schedule[dateStr].filter(v => v !== btn.value);
                    } else {
                        schedule[dateStr].push(btn.value);
                    }

                    if (schedule[dateStr].length === 0) delete schedule[dateStr];

                    // Auto-fill logic for "入り"
                    if (btn.value === '入り' && autoFillChain) {
                        const parts = dateStr.split('/');
                        const year = parseInt(parts[0], 10);
                        const month = parseInt(parts[1], 10) - 1;
                        const date = parseInt(parts[2], 10);

                        // next day
                        const d1 = new Date(year, month, date + 1);
                        const dateStr1 = `${d1.getFullYear()}/${String(d1.getMonth() + 1).padStart(2, '0')}/${String(d1.getDate()).padStart(2, '0')}`;

                        // day after next
                        const d2 = new Date(year, month, date + 2);
                        const dateStr2 = `${d2.getFullYear()}/${String(d2.getMonth() + 1).padStart(2, '0')}/${String(d2.getDate()).padStart(2, '0')}`;

                        if (isAdding) {
                            // Add "明け" to next day
                            if (!schedule[dateStr1]) schedule[dateStr1] = [];
                            if (!schedule[dateStr1].includes('明け')) {
                                schedule[dateStr1].push('明け');
                            }
                            // Add "休み" to day after next
                            if (!schedule[dateStr2]) schedule[dateStr2] = [];
                            if (!schedule[dateStr2].includes('休み')) {
                                schedule[dateStr2].push('休み');
                            }
                        } else {
                            // Remove "明け" from next day
                            if (schedule[dateStr1]) {
                                schedule[dateStr1] = schedule[dateStr1].filter(v => v !== '明け');
                                if (schedule[dateStr1].length === 0) delete schedule[dateStr1];
                            }
                            // Remove "休み" from day after next
                            if (schedule[dateStr2]) {
                                schedule[dateStr2] = schedule[dateStr2].filter(v => v !== '休み');
                                if (schedule[dateStr2].length === 0) delete schedule[dateStr2];
                            }
                        }
                    }

                    saveToStorage();
                    renderCalendar();
                });
                btnGroup.appendChild(button);
            });

            // 2. Existing Custom Shifts (Render as Buttons)
            const standardValues = ['日勤', '入り', '明け', '休み', '-'];
            const customValues = currentShifts.filter(v => !standardValues.includes(v));

            customValues.forEach(val => {
                const button = document.createElement('button');
                button.className = 'shift-button-item active';
                button.textContent = val;
                button.style.setProperty('--btn-color', shiftColors['custom']);

                button.addEventListener('click', (e) => {
                    e.stopPropagation();
                    // Remove ONE instance of this value
                    const index = schedule[dateStr].indexOf(val);
                    if (index > -1) {
                        schedule[dateStr].splice(index, 1);
                    }

                    if (schedule[dateStr].length === 0) delete schedule[dateStr];
                    saveToStorage();
                    renderCalendar();
                });
                btnGroup.appendChild(button);
            });

            // 3. Permanent Input for adding new
            const input = document.createElement('input');
            input.type = 'text';
            input.className = 'shift-input-inline';
            input.placeholder = 'フリーワード';

            input.addEventListener('click', (ev) => ev.stopPropagation());
            input.addEventListener('input', (ev) => ev.stopPropagation());

            const confirmInput = () => {
                const val = input.value.trim();
                if (val) {
                    if (!schedule[dateStr]) schedule[dateStr] = [];
                    // Prevent duplicates
                    if (!schedule[dateStr].includes(val)) {
                        schedule[dateStr].push(val);
                    }
                    saveToStorage();
                    renderCalendar();
                }
            };

            input.addEventListener('blur', (e) => {
                confirmInput();
            });
            input.addEventListener('keydown', (ev) => {
                if (ev.isComposing) return;
                if (ev.key === 'Enter') input.blur();
            });

            btnGroup.appendChild(input);

            div.appendChild(btnGroup);
        }

        return div;
    }

    function saveToStorage() {
        localStorage.setItem('tomo_schedule', JSON.stringify(schedule));
    }

    function downloadCSV() {
        const dateKeys = Object.keys(schedule).sort();
        if (dateKeys.length === 0) {
            showToast('予定が入力されていません');
            return;
        }

        let csvContent = "Start Date,Subject,All Day Event\n";

        dateKeys.forEach(date => {
            const shifts = schedule[date];
            if (Array.isArray(shifts)) {
                // Sort Order: Day -> In -> Out -> Off -> Custom
                const sortOrder = ['日勤', '入り', '明け', '休み'];

                shifts.sort((a, b) => {
                    let idxA = sortOrder.indexOf(a);
                    let idxB = sortOrder.indexOf(b);
                    if (idxA === -1) idxA = 999;
                    if (idxB === -1) idxB = 999;
                    if (idxA !== idxB) return idxA - idxB;
                    return a.localeCompare(b);
                });

                shifts.forEach(subject => {
                    csvContent += `"${date}","${subject}","TRUE"\n`;
                });
            } else if (shifts) {
                csvContent += `"${date}","${shifts}","TRUE"\n`;
            }
        });

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `tomo_schedule_${new Date().getTime()}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        showToast('CSVをダウンロードしました');
    }

    function showToast(message) {
        toast.textContent = message;
        toast.classList.remove('hidden');
        setTimeout(() => {
            toast.classList.add('hidden');
        }, 3000);
    }
});
