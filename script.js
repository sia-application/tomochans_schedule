document.addEventListener('DOMContentLoaded', () => {
    // --- State ---
    let currentDate = new Date();
    let selectedShift = '日勤';
    let customShiftValue = '';
    const schedule = JSON.parse(localStorage.getItem('tomo_schedule') || '{}');

    // --- DOM Elements ---
    const calendarGrid = document.getElementById('calendarGrid');
    const currentMonthYear = document.getElementById('currentMonthYear');
    const prevMonthBtn = document.getElementById('prevMonth');
    const nextMonthBtn = document.getElementById('nextMonth');
    const shiftBtns = document.querySelectorAll('.shift-btn');
    const customShiftInput = document.getElementById('customShiftInput');
    const customShiftName = document.getElementById('customShiftName');
    const setCustomShiftBtn = document.getElementById('setCustomShift');
    const downloadCsvBtn = document.getElementById('downloadCsv');
    const clearAllBtn = document.getElementById('clearAll');
    const toast = document.getElementById('toast');

    // --- Shift Options ---
    const SHIFT_TYPES = ['-', '日勤', '入り', '明け', '休み'];
    const shiftColors = {
        '日勤': '#fd8f8f', // Updated to match user change in index.html
        '入り': '#fed7aa', // More saturated pastel orange
        '明け': '#e9d5ff', // More saturated pastel purple
        '休み': '#bbf7d0', // More saturated pastel green
        'custom': '#60a5fa', // Blue for custom shifts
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

    shiftBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            shiftBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            selectedShift = btn.dataset.shift;

            if (selectedShift === 'custom') {
                customShiftInput.classList.remove('hidden');
            } else {
                customShiftInput.classList.add('hidden');
            }
        });
    });

    setCustomShiftBtn.addEventListener('click', () => {
        const val = customShiftName.value.trim();
        if (val) {
            customShiftValue = val;
            showToast(`カスタムシフト「${val}」をセットしました。カレンダーをクリックして入力できます。`);
        } else {
            showToast('シフト名を入力してください');
        }
    });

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

        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        // Prev month days
        const prevMonthLastDay = new Date(year, month, 0).getDate();
        for (let i = firstDay - 1; i >= 0; i--) {
            const dayDiv = createDayElement(prevMonthLastDay - i, true);
            calendarGrid.appendChild(dayDiv);
        }

        // Current month days
        const today = new Date();
        for (let i = 1; i <= daysInMonth; i++) {
            const isToday = i === today.getDate() && month === today.getMonth() && year === today.getFullYear();
            const dateStr = `${year}/${String(month + 1).padStart(2, '0')}/${String(i).padStart(2, '0')}`;
            const dayDiv = createDayElement(i, false, isToday, dateStr);
            calendarGrid.appendChild(dayDiv);
        }
    }

    function createDayElement(num, isOtherMonth, isToday = false, dateStr = '') {
        const div = document.createElement('div');
        div.className = `day ${isOtherMonth ? 'other-month' : ''} ${isToday ? 'today' : ''}`;

        const numSpan = document.createElement('span');
        numSpan.className = 'day-number';
        numSpan.textContent = num;
        div.appendChild(numSpan);

        if (!isOtherMonth) {
            const select = document.createElement('select');
            select.className = 'shift-select';

            // Build options
            let options = [...SHIFT_TYPES];

            // Add current value to options ONLY IF it is not in the standard list
            const currentVal = schedule[dateStr];
            if (currentVal && !options.includes(currentVal)) {
                options.push(currentVal);
            }

            options.forEach(opt => {
                const option = document.createElement('option');
                option.value = opt === '-' ? '' : opt;
                option.textContent = opt;
                if (currentVal === option.value) {
                    option.selected = true;
                }
                select.appendChild(option);
            });

            // Update color if shift exists
            if (schedule[dateStr]) {
                div.setAttribute('data-has-shift', 'true');
                const color = shiftColors[schedule[dateStr]] || shiftColors['default'];
                div.style.setProperty('--shift-color', color);
            }

            select.addEventListener('change', (e) => {
                const oldVal = schedule[dateStr];
                const newVal = e.target.value;

                if (newVal === '') {
                    delete schedule[dateStr];
                    div.removeAttribute('data-has-shift');
                } else {
                    schedule[dateStr] = newVal;
                    div.setAttribute('data-has-shift', 'true');
                    const color = shiftColors[newVal] || shiftColors['default'];
                    div.style.setProperty('--shift-color', color);
                }

                // If the old value was a custom one, remove it from the dropdown
                if (oldVal && !SHIFT_TYPES.includes(oldVal) && oldVal !== newVal) {
                    const customOpt = Array.from(select.options).find(o => o.value === oldVal);
                    if (customOpt) customOpt.remove();
                }

                saveToStorage();
            });

            div.appendChild(select);

            // Clicking the day can also trigger the sidebar "selectedShift" to fill quickly
            div.addEventListener('click', (e) => {
                if (e.target === select) return; // Don't trigger if select itself is clicked

                if (selectedShift === 'delete') {
                    const oldVal = schedule[dateStr];
                    select.value = '';
                    delete schedule[dateStr];
                    div.removeAttribute('data-has-shift');

                    // Remove custom option if it exists
                    if (oldVal && !SHIFT_TYPES.includes(oldVal)) {
                        const customOpt = Array.from(select.options).find(o => o.value === oldVal);
                        if (customOpt) customOpt.remove();
                    }
                } else {
                    const oldVal = schedule[dateStr];
                    const val = selectedShift === 'custom' ? (customShiftValue || 'フリー') : selectedShift;

                    // Remove old custom option if it's being replaced
                    if (oldVal && !SHIFT_TYPES.includes(oldVal) && oldVal !== val) {
                        const customOpt = Array.from(select.options).find(o => o.value === oldVal);
                        if (customOpt) customOpt.remove();
                    }

                    // Add custom val to options if it doesn't exist
                    let exists = Array.from(select.options).some(o => o.value === val);
                    if (!exists && val !== '') {
                        const option = document.createElement('option');
                        option.value = val;
                        option.textContent = val;
                        select.appendChild(option);
                    }

                    select.value = val;
                    schedule[dateStr] = val;
                    div.setAttribute('data-has-shift', 'true');
                    const color = shiftColors[val] || shiftColors['default'];
                    div.style.setProperty('--shift-color', color);
                }
                saveToStorage();
            });
        }

        return div;
    }

    function saveToStorage() {
        localStorage.setItem('tomo_schedule', JSON.stringify(schedule));
    }

    function downloadCSV() {
        const entries = Object.entries(schedule).sort((a, b) => a[0].localeCompare(b[0]));
        if (entries.length === 0) {
            showToast('予定が入力されていません');
            return;
        }

        let csvContent = "Subject,Start Date,All Day Event\n";
        entries.forEach(([date, subject]) => {
            csvContent += `"${subject}","${date}","TRUE"\n`;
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
