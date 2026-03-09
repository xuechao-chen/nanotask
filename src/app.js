import Store from './store.js';
import WindowControl from './window.js';

let currentDate = Store.todayStr();

function generateSlots(startHour, endHour) {
  const slots = [];
  for (let h = startHour; h <= endHour; h++) {
    slots.push(`${String(h).padStart(2, '0')}:00`);
    if (h < endHour) {
      slots.push(`${String(h).padStart(2, '0')}:30`);
    }
  }
  return slots;
}

function getCurrentSlot() {
  const now = new Date();
  const h = now.getHours();
  const m = now.getMinutes();
  return `${String(h).padStart(2, '0')}:${m < 30 ? '00' : '30'}`;
}

function renderTimeline() {
  const config = Store.config;
  const slots = generateSlots(config.startHour, config.endHour);
  const currentSlot = getCurrentSlot();

  const slotsContainer = document.getElementById('slots');
  slotsContainer.innerHTML = '';

  for (const slot of slots) {
    const tasks = Store.getTasksForSlot(slot);
    const slotEl = document.createElement('div');
    slotEl.className = 'slot' + (slot === currentSlot ? ' current' : '');
    slotEl.dataset.slot = slot;

    // Drop zone
    slotEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      slotEl.classList.add('drag-over');
    });
    slotEl.addEventListener('dragleave', () => {
      slotEl.classList.remove('drag-over');
    });
    slotEl.addEventListener('drop', async (e) => {
      e.preventDefault();
      slotEl.classList.remove('drag-over');
      const taskId = e.dataTransfer.getData('text/plain');
      if (taskId) {
        await Store.moveTask(taskId, slot);
        renderTimeline();
        updateExpandWidth();
      }
    });

    // Time label
    const timeLabel = document.createElement('div');
    timeLabel.className = 'time-label';
    timeLabel.textContent = slot;
    slotEl.appendChild(timeLabel);

    // Content area
    const content = document.createElement('div');
    content.className = 'slot-content';

    if (tasks.length > 0) {
      for (const task of tasks) {
        const taskEl = document.createElement('div');
        taskEl.className = 'task-item' + (task.completed ? ' completed' : '');
        taskEl.draggable = true;
        taskEl.dataset.taskId = task.id;

        taskEl.addEventListener('dragstart', (e) => {
          e.dataTransfer.setData('text/plain', task.id);
        });

        taskEl.addEventListener('click', async () => {
          await Store.toggleTask(task.id);
          renderTimeline();
        });

        taskEl.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          showContextMenu(e.clientX, e.clientY, task.id);
        });

        const dot = document.createElement('div');
        dot.className = 'task-dot';

        const title = document.createElement('span');
        title.className = 'task-title';
        title.textContent = task.title;

        taskEl.appendChild(dot);
        taskEl.appendChild(title);
        content.appendChild(taskEl);
      }

      // Also allow adding more tasks to same slot
      const addArea = document.createElement('div');
      addArea.className = 'slot-empty';
      addArea.addEventListener('click', () => showInput(content, slot));
      content.appendChild(addArea);
    } else {
      const emptyArea = document.createElement('div');
      emptyArea.className = 'slot-empty';
      emptyArea.addEventListener('click', () => showInput(content, slot));
      content.appendChild(emptyArea);
    }

    slotEl.appendChild(content);
    slotsContainer.appendChild(slotEl);
  }
}

function showInput(container, slot) {
  const existing = container.querySelector('.slot-empty');
  if (existing) existing.style.display = 'none';

  const input = document.createElement('input');
  input.className = 'slot-input';
  input.type = 'text';
  input.placeholder = 'Task name...';
  container.appendChild(input);
  input.focus();

  let committed = false;
  async function commit() {
    if (committed) return;
    committed = true;
    const title = input.value.trim();
    if (title) {
      await Store.addTask(slot, title);
      renderTimeline();
      updateExpandWidth();
    } else {
      renderTimeline();
    }
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commit();
    if (e.key === 'Escape') renderTimeline();
  });

  input.addEventListener('blur', commit);
}

function showContextMenu(x, y, taskId) {
  closeContextMenu();

  const menu = document.createElement('div');
  menu.className = 'context-menu';
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
  menu.id = 'context-menu';

  const deleteItem = document.createElement('div');
  deleteItem.className = 'menu-item danger';
  deleteItem.textContent = 'Delete';
  deleteItem.addEventListener('click', async () => {
    await Store.deleteTask(taskId);
    closeContextMenu();
    renderTimeline();
    updateExpandWidth();
  });

  menu.appendChild(deleteItem);
  document.body.appendChild(menu);

  setTimeout(() => {
    document.addEventListener('click', closeContextMenu, { once: true });
  }, 0);
}

function closeContextMenu() {
  const menu = document.getElementById('context-menu');
  if (menu) menu.remove();
}

function updateExpandWidth() {
  if (Store.dayData && Store.dayData.tasks.length > 0) {
    const w = WindowControl.calculateWidth(Store.dayData.tasks);
    WindowControl.expandedWidth = w;
  }
}

function updateDateDisplay() {
  const dateEl = document.getElementById('current-date');
  if (dateEl) {
    const d = new Date(currentDate + 'T00:00:00');
    dateEl.textContent = d.toLocaleDateString('zh-CN', {
      month: 'short',
      day: 'numeric',
      weekday: 'short',
    });
  }
}

function toggleSettings() {
  const panel = document.getElementById('settings-panel');
  panel.classList.toggle('visible');
}

async function saveSettings() {
  const startHour = parseInt(document.getElementById('start-hour').value) || 8;
  const endHour = parseInt(document.getElementById('end-hour').value) || 22;
  const config = { ...Store.config, startHour, endHour };
  await Store.saveConfig(config);
  renderTimeline();
}

function setupWindowBehavior() {
  document.body.addEventListener('mouseenter', async () => {
    WindowControl.cancelCollapse();
    if (WindowControl.collapsed) {
      updateExpandWidth();
      await WindowControl.expand(WindowControl.expandedWidth);
      renderTimeline();
    }
  });

  document.body.addEventListener('mouseleave', () => {
    WindowControl.scheduleCollapse();
  });
}

function startTimeUpdater() {
  setInterval(() => {
    renderTimeline();
  }, 60000);
}

async function init() {
  const config = await Store.loadConfig();
  await WindowControl.init(config);
  await Store.loadTasks(currentDate);

  document.body.classList.add('collapsed');
  updateDateDisplay();
  setupWindowBehavior();
  startTimeUpdater();

  document.getElementById('btn-settings').addEventListener('click', toggleSettings);
  document.getElementById('start-hour').value = config.startHour;
  document.getElementById('end-hour').value = config.endHour;
  document.getElementById('start-hour').addEventListener('change', saveSettings);
  document.getElementById('end-hour').addEventListener('change', saveSettings);
}

init();
