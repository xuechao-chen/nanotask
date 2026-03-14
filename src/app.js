import Store from './store.js';
import WindowControl from './window.js';

let currentDate = Store.todayStr();
let allSlots = [];

// Drag-select state (for creating new tasks)
let dragSelecting = false;
let dragStartSlot = null;
let dragEndSlot = null;

// Task drag-move state
let taskDragging = false;
let taskDragId = null;
let taskDragOffsetSlots = 0; // offset from mouse slot to task start

// Task edge-resize state
let edgeResizing = false;
let edgeResizeId = null;
let edgeResizeEdge = null; // 'top' or 'bottom'

// Selected task (for Delete key)
let selectedTaskId = null;

// Global tasks collapsed state
let globalTasksCollapsed = false;

// Pin state — when pinned, window won't auto-collapse
let pinned = false;

// Connection drag state (for creating dependencies)
let connDragging = false;
let connSourceTaskId = null;
let connSourceEl = null;

// Edge resize state (right edge of window)
let edgeDragging = false;
let edgeDragStartX = 0;
let edgeDragStartWidth = 0;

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

function slotRange(a, b) {
  const ai = allSlots.indexOf(a);
  const bi = allSlots.indexOf(b);
  const lo = Math.min(ai, bi);
  const hi = Math.max(ai, bi);
  return { startSlot: allSlots[lo], endSlot: allSlots[hi], startIdx: lo, endIdx: hi };
}

function getSlotFromY(y) {
  const slotEls = document.querySelectorAll('.slot');
  for (const el of slotEls) {
    const rect = el.getBoundingClientRect();
    if (y >= rect.top && y < rect.bottom) {
      return el.dataset.slot;
    }
  }
  // Clamp to first/last
  if (slotEls.length > 0) {
    const first = slotEls[0].getBoundingClientRect();
    if (y < first.top) return slotEls[0].dataset.slot;
    return slotEls[slotEls.length - 1].dataset.slot;
  }
  return null;
}

// Overlap layout
function computeOverlapLayout(tasks) {
  if (tasks.length === 0) return {};
  const sorted = tasks.slice().sort((a, b) => {
    const ai = allSlots.indexOf(a.slot);
    const bi = allSlots.indexOf(b.slot);
    if (ai !== bi) return ai - bi;
    const aDur = a.endSlot ? allSlots.indexOf(a.endSlot) - ai : 0;
    const bDur = b.endSlot ? allSlots.indexOf(b.endSlot) - bi : 0;
    return bDur - aDur;
  });

  const layout = {};
  const columns = [];

  for (const task of sorted) {
    const startIdx = allSlots.indexOf(task.slot);
    const endIdx = task.endSlot ? allSlots.indexOf(task.endSlot) : startIdx;

    let placed = false;
    for (let c = 0; c < columns.length; c++) {
      const lastInCol = columns[c][columns[c].length - 1];
      if (lastInCol.endIdx < startIdx) {
        columns[c].push({ endIdx, taskId: task.id });
        layout[task.id] = { col: c, totalCols: 0 };
        placed = true;
        break;
      }
    }
    if (!placed) {
      columns.push([{ endIdx, taskId: task.id }]);
      layout[task.id] = { col: columns.length - 1, totalCols: 0 };
    }
  }

  const totalCols = columns.length;
  for (const id in layout) {
    layout[id].totalCols = totalCols;
  }
  return layout;
}

function renderTimeline() {
  const config = Store.config;
  allSlots = generateSlots(config.startHour, config.endHour);
  const currentSlot = getCurrentSlot();

  const slotsContainer = document.getElementById('slots');
  slotsContainer.innerHTML = '';

  const tasks = Store.dayData ? Store.dayData.tasks : [];
  const layout = computeOverlapLayout(tasks);
  const renderedTasks = new Set();

  for (let si = 0; si < allSlots.length; si++) {
    const slot = allSlots[si];
    const slotEl = document.createElement('div');
    slotEl.className = 'slot' + (slot === currentSlot ? ' current' : '');
    slotEl.dataset.slot = slot;
    slotEl.dataset.slotIdx = si;

    const timeLabel = document.createElement('div');
    timeLabel.className = 'time-label';
    timeLabel.textContent = slot;
    slotEl.appendChild(timeLabel);

    const content = document.createElement('div');
    content.className = 'slot-content';

    const tasksHere = tasks.filter(t => t.slot === slot);
    for (const task of tasksHere) {
      if (renderedTasks.has(task.id)) continue;
      renderedTasks.add(task.id);

      const spanCount = Store.getTaskSlotCount(task, allSlots);
      const lo = layout[task.id] || { col: 0, totalCols: 1 };
      const colWidth = 100 / lo.totalCols;

      const taskEl = document.createElement('div');
      taskEl.className = 'task-block' + (task.completed ? ' completed' : '');
      taskEl.dataset.taskId = task.id;
      taskEl.style.left = (lo.col * colWidth) + '%';
      taskEl.style.width = colWidth + '%';
      if (spanCount > 1) {
        taskEl.dataset.spanCount = spanCount;
      }

      // Top resize handle
      const handleTop = document.createElement('div');
      handleTop.className = 'resize-handle resize-top';
      handleTop.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        edgeResizing = true;
        edgeResizeId = task.id;
        edgeResizeEdge = 'top';
      });

      // Task body (dot + title)
      const titleWrap = document.createElement('div');
      titleWrap.className = 'task-body';

      const dot = document.createElement('div');
      dot.className = 'task-dot';

      const title = document.createElement('span');
      title.className = 'task-title';
      title.textContent = task.title;

      titleWrap.appendChild(dot);
      titleWrap.appendChild(title);

      // Hover tooltip for details
      if (task.details) {
        taskEl.addEventListener('mouseenter', (e) => showTooltip(e, task.details));
        taskEl.addEventListener('mouseleave', hideTooltip);
        taskEl.addEventListener('mousemove', moveTooltip);
      }

      // Bottom resize handle
      const handleBottom = document.createElement('div');
      handleBottom.className = 'resize-handle resize-bottom';
      handleBottom.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        edgeResizing = true;
        edgeResizeId = task.id;
        edgeResizeEdge = 'bottom';
      });

      // Click to select (for Delete key)
      taskEl.addEventListener('click', (e) => {
        e.stopPropagation();
        selectTask(task.id);
      });

      // Double-click anywhere on task to edit title
      taskEl.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const titleSpan = taskEl.querySelector('.task-title');
        if (titleSpan) startTitleEdit(titleSpan, task.id);
      });

      // Context menu (right-click) with Complete + Delete
      taskEl.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        showContextMenu(e.clientX, e.clientY, task.id);
      });

      // Drag-move: mousedown on the task body (not on handles)
      titleWrap.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        const startY = e.clientY;
        const taskStartIdx = allSlots.indexOf(task.slot);

        // Delay to distinguish click from drag
        let moved = false;
        const onMove = (me) => {
          if (!moved && Math.abs(me.clientY - startY) > 5) {
            moved = true;
            taskDragging = true;
            taskDragId = task.id;
            const mouseSlot = getSlotFromY(me.clientY);
            const mouseIdx = allSlots.indexOf(mouseSlot);
            taskDragOffsetSlots = taskStartIdx - mouseIdx;
            document.body.classList.add('dragging');
          }
        };
        const onUp = () => {
          document.removeEventListener('mousemove', onMove);
          document.removeEventListener('mouseup', onUp);
        };
        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
      });

      taskEl.appendChild(handleTop);
      taskEl.appendChild(titleWrap);
      taskEl.appendChild(handleBottom);

      // Connection points for dependency dragging
      const connTop = document.createElement('div');
      connTop.className = 'conn-point conn-top';
      connTop.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        startConnDrag(task.id, taskEl);
      });

      const connBottom = document.createElement('div');
      connBottom.className = 'conn-point conn-bottom';
      connBottom.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        startConnDrag(task.id, taskEl);
      });

      taskEl.appendChild(connTop);
      taskEl.appendChild(connBottom);

      content.appendChild(taskEl);
    }

    slotEl.appendChild(content);
    slotsContainer.appendChild(slotEl);

    // Drag-select for new tasks (only on empty area)
    slotEl.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      if (e.target.closest('.task-block') || e.target.closest('.add-overlay')) return;
      dragSelecting = true;
      dragStartSlot = slot;
      dragEndSlot = slot;
      updateDragHighlight();
    });
  }

  requestAnimationFrame(() => {
    fixMultiSlotHeights();
    positionTimeIndicator();
    createDependencySvg();
    renderDependencyLines();
  });
}

function startTitleEdit(titleEl, taskId) {
  const task = Store.dayData.tasks.find(t => t.id === taskId);
  if (!task) return;

  const textarea = document.createElement('textarea');
  textarea.className = 'title-edit';
  textarea.value = task.title;
  textarea.rows = Math.max(task.title.split('\n').length, 1);
  titleEl.replaceWith(textarea);
  textarea.focus();
  textarea.select();

  let done = false;
  async function commit() {
    if (done) return;
    done = true;
    const newTitle = textarea.value.trim();
    if (newTitle && newTitle !== task.title) {
      await Store.updateTask(taskId, { title: newTitle });
    }
    renderTimeline();
    updateExpandWidth();
  }

  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { done = true; renderTimeline(); }
  });
  textarea.addEventListener('blur', commit);
}

function fixMultiSlotHeights() {
  const slotEls = document.querySelectorAll('.slot');
  const taskBlocks = document.querySelectorAll('.task-block[data-span-count]');

  for (const block of taskBlocks) {
    const spanCount = parseInt(block.dataset.spanCount);
    const taskId = block.dataset.taskId;
    const task = Store.dayData.tasks.find(t => t.id === taskId);
    if (!task) continue;

    const startIdx = allSlots.indexOf(task.slot);
    const startSlotEl = slotEls[startIdx];
    const endSlotEl = slotEls[startIdx + spanCount - 1];
    if (!startSlotEl || !endSlotEl) continue;

    const startRect = startSlotEl.getBoundingClientRect();
    const endRect = endSlotEl.getBoundingClientRect();
    block.style.height = (endRect.bottom - startRect.top - 2) + 'px';
  }
}

function positionTimeIndicator() {
  // Remove existing indicator
  const old = document.getElementById('time-indicator');
  if (old) old.remove();

  const now = new Date();
  const h = now.getHours();
  const m = now.getMinutes();
  const slotHalf = m < 30 ? 0 : 30;
  const currentSlot = `${String(h).padStart(2, '0')}:${slotHalf === 0 ? '00' : '30'}`;
  const slotIdx = allSlots.indexOf(currentSlot);
  if (slotIdx === -1) return;

  const slotEls = document.querySelectorAll('.slot');
  const slotEl = slotEls[slotIdx];
  if (!slotEl) return;

  // Fraction within the 30-min slot (0.0 to 1.0)
  const minuteInSlot = m - slotHalf;
  const fraction = minuteInSlot / 30;

  const indicator = document.createElement('div');
  indicator.className = 'time-indicator';
  indicator.id = 'time-indicator';
  indicator.style.top = (fraction * 100) + '%';
  slotEl.appendChild(indicator);
}

// --- Dependency lines ---

function createDependencySvg() {
  const slotsContainer = document.getElementById('slots');
  let svg = slotsContainer.querySelector('.dependency-svg');
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('dependency-svg');
    // Arrowhead marker
    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    marker.setAttribute('id', 'arrowhead');
    marker.setAttribute('markerWidth', '8');
    marker.setAttribute('markerHeight', '6');
    marker.setAttribute('refX', '8');
    marker.setAttribute('refY', '3');
    marker.setAttribute('orient', 'auto');
    const polygon = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    polygon.setAttribute('points', '0 0, 8 3, 0 6');
    polygon.setAttribute('fill', '#8888cc');
    marker.appendChild(polygon);
    defs.appendChild(marker);
    svg.appendChild(defs);
    slotsContainer.appendChild(svg);
  }
  svg.style.height = slotsContainer.scrollHeight + 'px';
}

function renderDependencyLines() {
  const slotsContainer = document.getElementById('slots');
  const svg = slotsContainer.querySelector('.dependency-svg');
  if (!svg) return;

  // Clear existing lines (keep defs)
  svg.querySelectorAll('.dep-line').forEach(el => el.remove());

  const tasks = Store.dayData ? Store.dayData.tasks : [];
  const containerRect = slotsContainer.getBoundingClientRect();

  for (const task of tasks) {
    if (!task.deps || task.deps.length === 0) continue;
    const depEl = slotsContainer.querySelector(`.task-block[data-task-id="${task.id}"]`);
    if (!depEl) continue;

    for (const predId of task.deps) {
      const predEl = slotsContainer.querySelector(`.task-block[data-task-id="${predId}"]`);
      if (!predEl) continue;

      const predRect = predEl.getBoundingClientRect();
      const depRect = depEl.getBoundingClientRect();

      // Coordinates relative to slotsContainer (account for scroll)
      const x1 = predRect.left + predRect.width / 2 - containerRect.left;
      const y1 = predRect.bottom - containerRect.top + slotsContainer.scrollTop;
      const x2 = depRect.left + depRect.width / 2 - containerRect.left;
      const y2 = depRect.top - containerRect.top + slotsContainer.scrollTop;

      const dy = Math.abs(y2 - y1);
      const cp = Math.max(dy * 0.4, 20);

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M ${x1} ${y1} C ${x1} ${y1 + cp}, ${x2} ${y2 - cp}, ${x2} ${y2}`);
      path.classList.add('dep-line');
      path.setAttribute('marker-end', 'url(#arrowhead)');
      path.style.pointerEvents = 'stroke';

      // Right-click to remove
      path.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        showDepContextMenu(e.clientX, e.clientY, predId, task.id);
      });

      // Double-click to remove
      path.addEventListener('dblclick', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await Store.removeDependency(predId, task.id);
        renderTimeline();
      });

      svg.appendChild(path);
    }
  }
}

function showDepContextMenu(x, y, predId, depId) {
  closeContextMenu();

  const menu = document.createElement('div');
  menu.className = 'context-menu';
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
  menu.id = 'context-menu';

  const removeItem = document.createElement('div');
  removeItem.className = 'menu-item danger';
  removeItem.textContent = 'Remove Dependency';
  removeItem.addEventListener('click', async () => {
    await Store.removeDependency(predId, depId);
    closeContextMenu();
    renderTimeline();
  });
  menu.appendChild(removeItem);

  document.body.appendChild(menu);

  setTimeout(() => {
    document.addEventListener('click', closeContextMenu, { once: true });
  }, 0);
}

// --- Connection drag ---

function startConnDrag(taskId, taskEl) {
  connDragging = true;
  connSourceTaskId = taskId;
  connSourceEl = taskEl;
  document.body.classList.add('conn-dragging');
}

// --- Global mouse tracking ---

document.addEventListener('mousemove', (e) => {
  const slot = getSlotFromY(e.clientY);

  // Connection drag — draw temp line
  if (connDragging && connSourceEl) {
    const slotsContainer = document.getElementById('slots');
    const svg = slotsContainer.querySelector('.dependency-svg');
    if (svg) {
      let tempLine = svg.querySelector('.dep-line-temp');
      if (!tempLine) {
        tempLine = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        tempLine.classList.add('dep-line-temp');
        svg.appendChild(tempLine);
      }
      const containerRect = slotsContainer.getBoundingClientRect();
      const srcRect = connSourceEl.getBoundingClientRect();
      const x1 = srcRect.left + srcRect.width / 2 - containerRect.left;
      const y1 = srcRect.bottom - containerRect.top + slotsContainer.scrollTop;
      const x2 = e.clientX - containerRect.left;
      const y2 = e.clientY - containerRect.top + slotsContainer.scrollTop;
      const dy = Math.abs(y2 - y1);
      const cp = Math.max(dy * 0.4, 20);
      tempLine.setAttribute('d', `M ${x1} ${y1} C ${x1} ${y1 + cp}, ${x2} ${y2 - cp}, ${x2} ${y2}`);
    }
    return;
  }

  if (!slot) return;

  // Drag-select highlight
  if (dragSelecting) {
    dragEndSlot = slot;
    updateDragHighlight();
  }

  // Task drag-move preview
  if (taskDragging && taskDragId) {
    const mouseIdx = allSlots.indexOf(slot);
    const newStart = Math.max(0, Math.min(mouseIdx + taskDragOffsetSlots, allSlots.length - 1));
    // Highlight target
    document.querySelectorAll('.slot').forEach((el, i) => {
      el.classList.toggle('drag-select', i === newStart);
    });
  }

  // Edge resize preview
  if (edgeResizing && edgeResizeId) {
    const task = Store.dayData.tasks.find(t => t.id === edgeResizeId);
    if (!task) return;
    const mouseIdx = allSlots.indexOf(slot);
    const startIdx = allSlots.indexOf(task.slot);
    const endIdx = task.endSlot ? allSlots.indexOf(task.endSlot) : startIdx;

    let previewStart, previewEnd;
    if (edgeResizeEdge === 'top') {
      previewStart = Math.min(mouseIdx, endIdx);
      previewEnd = endIdx;
    } else {
      previewStart = startIdx;
      previewEnd = Math.max(mouseIdx, startIdx);
    }
    document.querySelectorAll('.slot').forEach((el, i) => {
      el.classList.toggle('drag-select', i >= previewStart && i <= previewEnd);
    });
  }
});

document.addEventListener('mouseup', async (e) => {
  // Finish connection drag
  if (connDragging) {
    connDragging = false;
    document.body.classList.remove('conn-dragging');
    // Remove temp line
    const slotsContainer = document.getElementById('slots');
    const svg = slotsContainer.querySelector('.dependency-svg');
    if (svg) {
      const tempLine = svg.querySelector('.dep-line-temp');
      if (tempLine) tempLine.remove();
    }
    // Check if dropped on a connection point of another task
    const target = document.elementFromPoint(e.clientX, e.clientY);
    if (target) {
      const targetTask = target.closest('.task-block');
      if (targetTask && targetTask.dataset.taskId !== connSourceTaskId) {
        await Store.addDependency(connSourceTaskId, targetTask.dataset.taskId);
        renderTimeline();
      }
    }
    connSourceTaskId = null;
    connSourceEl = null;
    return;
  }

  // Finish drag-select (new task creation)
  if (dragSelecting) {
    dragSelecting = false;
    if (dragStartSlot) {
      const { startSlot, endSlot } = slotRange(dragStartSlot, dragEndSlot);
      clearDragHighlight();
      showAddOverlay(startSlot, startSlot === endSlot ? null : endSlot);
    }
    return;
  }

  // Finish task drag-move
  if (taskDragging && taskDragId) {
    taskDragging = false;
    document.body.classList.remove('dragging');
    const slot = getSlotFromY(e.clientY);
    if (slot) {
      const mouseIdx = allSlots.indexOf(slot);
      const newStartIdx = Math.max(0, Math.min(mouseIdx + taskDragOffsetSlots, allSlots.length - 1));
      await Store.moveTask(taskDragId, allSlots[newStartIdx]);
      renderTimeline();
      updateExpandWidth();
    }
    clearDragHighlight();
    taskDragId = null;
    return;
  }

  // Finish edge resize
  if (edgeResizing && edgeResizeId) {
    edgeResizing = false;
    const slot = getSlotFromY(e.clientY);
    if (slot) {
      const task = Store.dayData.tasks.find(t => t.id === edgeResizeId);
      if (task) {
        const mouseIdx = allSlots.indexOf(slot);
        const startIdx = allSlots.indexOf(task.slot);
        const endIdx = task.endSlot ? allSlots.indexOf(task.endSlot) : startIdx;

        let newStart, newEnd;
        if (edgeResizeEdge === 'top') {
          newStart = Math.min(mouseIdx, endIdx);
          newEnd = endIdx;
        } else {
          newStart = startIdx;
          newEnd = Math.max(mouseIdx, startIdx);
        }
        await Store.updateTask(edgeResizeId, {
          slot: allSlots[newStart],
          endSlot: newStart === newEnd ? null : allSlots[newEnd],
        });
        renderTimeline();
        updateExpandWidth();
      }
    }
    clearDragHighlight();
    edgeResizeId = null;
    return;
  }
});

function updateDragHighlight() {
  if (!dragStartSlot || !dragEndSlot) return;
  const { startIdx, endIdx } = slotRange(dragStartSlot, dragEndSlot);
  document.querySelectorAll('.slot').forEach((el, i) => {
    el.classList.toggle('drag-select', i >= startIdx && i <= endIdx);
  });
}

function clearDragHighlight() {
  document.querySelectorAll('.slot.drag-select').forEach(el => el.classList.remove('drag-select'));
}

function showAddOverlay(startSlot, endSlot) {
  const slotIdx = allSlots.indexOf(startSlot);
  const slotEls = document.querySelectorAll('.slot');
  const slotEl = slotEls[slotIdx];
  if (!slotEl) return;

  const content = slotEl.querySelector('.slot-content');
  const overlay = document.createElement('div');
  overlay.className = 'add-overlay';

  const input = document.createElement('input');
  input.type = 'text';
  input.placeholder = endSlot ? `${startSlot} → ${endSlot}` : startSlot;

  overlay.appendChild(input);
  content.appendChild(overlay);
  input.focus();

  let committed = false;
  async function commit() {
    if (committed) return;
    committed = true;
    const title = input.value.trim();
    if (title) {
      await Store.addTask(startSlot, title, endSlot);
      renderTimeline();
      updateExpandWidth();
    } else {
      overlay.remove();
    }
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commit();
    if (e.key === 'Escape') { committed = true; overlay.remove(); }
  });
  input.addEventListener('blur', () => setTimeout(commit, 100));
}

function selectTask(id) {
  selectedTaskId = id;
  document.querySelectorAll('.task-block').forEach(el => {
    el.classList.toggle('selected', el.dataset.taskId === id);
  });
}

function deselectTask() {
  selectedTaskId = null;
  document.querySelectorAll('.task-block.selected').forEach(el => el.classList.remove('selected'));
}

function showContextMenu(x, y, taskId) {
  closeContextMenu();
  selectTask(taskId);

  const task = Store.dayData.tasks.find(t => t.id === taskId);
  if (!task) return;

  const menu = document.createElement('div');
  menu.className = 'context-menu';
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
  menu.id = 'context-menu';

  // Toggle complete
  const completeItem = document.createElement('div');
  completeItem.className = 'menu-item';
  completeItem.textContent = task.completed ? 'Uncomplete' : 'Complete';
  completeItem.addEventListener('click', async () => {
    await Store.toggleTask(taskId);
    closeContextMenu();
    renderTimeline();
  });
  menu.appendChild(completeItem);

  // Edit Details
  const detailsItem = document.createElement('div');
  detailsItem.className = 'menu-item';
  detailsItem.textContent = 'Edit Details';
  detailsItem.addEventListener('click', () => {
    closeContextMenu();
    showDetailsEditor(taskId, 'timeline');
  });
  menu.appendChild(detailsItem);

  // Next Day
  const nextDayItem = document.createElement('div');
  nextDayItem.className = 'menu-item';
  nextDayItem.textContent = 'Next Day';
  nextDayItem.addEventListener('click', async () => {
    await Store.moveTaskToNextDay(taskId);
    closeContextMenu();
    renderTimeline();
    updateExpandWidth();
  });
  menu.appendChild(nextDayItem);

  // Delete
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

// --- Tooltip ---

function showTooltip(e, text) {
  hideTooltip();
  const tip = document.createElement('div');
  tip.className = 'tooltip';
  tip.id = 'task-tooltip';
  tip.textContent = text;
  document.body.appendChild(tip);
  positionTooltip(tip, e.clientX, e.clientY);
}

function moveTooltip(e) {
  const tip = document.getElementById('task-tooltip');
  if (tip) positionTooltip(tip, e.clientX, e.clientY);
}

function hideTooltip() {
  const tip = document.getElementById('task-tooltip');
  if (tip) tip.remove();
}

function positionTooltip(tip, x, y) {
  tip.style.left = (x + 12) + 'px';
  tip.style.top = (y + 12) + 'px';
}

// --- Details editor ---

function showDetailsEditor(taskId, source) {
  closeDetailsEditor();

  let task, saveFn;
  if (source === 'timeline') {
    task = Store.dayData.tasks.find(t => t.id === taskId);
    saveFn = async (details) => {
      await Store.updateTask(taskId, { details: details || null });
      renderTimeline();
    };
  } else {
    task = Store.globalTasks.tasks.find(t => t.id === taskId);
    saveFn = async (details) => {
      await Store.updateGlobalTask(taskId, { details: details || null });
      renderGlobalTasks();
    };
  }
  if (!task) return;

  const overlay = document.createElement('div');
  overlay.className = 'details-overlay';
  overlay.id = 'details-overlay';

  const panel = document.createElement('div');
  panel.className = 'details-panel';

  const header = document.createElement('div');
  header.className = 'details-header';
  header.textContent = task.title.split('\n')[0];

  const textarea = document.createElement('textarea');
  textarea.className = 'details-textarea';
  textarea.value = task.details || '';
  textarea.placeholder = 'Add details... (Shift+Enter for newline)';

  const actions = document.createElement('div');
  actions.className = 'details-actions';

  const saveBtn = document.createElement('button');
  saveBtn.className = 'details-btn save';
  saveBtn.textContent = 'Save';
  saveBtn.addEventListener('click', async () => {
    await saveFn(textarea.value.trim());
    closeDetailsEditor();
  });

  const cancelBtn = document.createElement('button');
  cancelBtn.className = 'details-btn cancel';
  cancelBtn.textContent = 'Cancel';
  cancelBtn.addEventListener('click', closeDetailsEditor);

  actions.appendChild(cancelBtn);
  actions.appendChild(saveBtn);
  panel.appendChild(header);
  panel.appendChild(textarea);
  panel.appendChild(actions);
  overlay.appendChild(panel);
  document.body.appendChild(overlay);

  textarea.focus();

  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      saveBtn.click();
    }
    if (e.key === 'Escape') closeDetailsEditor();
  });

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) closeDetailsEditor();
  });
}

function closeDetailsEditor() {
  const el = document.getElementById('details-overlay');
  if (el) el.remove();
}

function updateExpandWidth() {
  if (Store.dayData && Store.dayData.tasks.length > 0) {
    const w = WindowControl.calculateWidth(Store.dayData.tasks);
    const savedWidth = Store.config?.expandWidth || 280;
    WindowControl.expandedWidth = Math.max(w, savedWidth);
  }
}

function toggleSettings() {
  const panel = document.getElementById('settings-panel');
  panel.classList.toggle('visible');
}

function togglePin() {
  pinned = !pinned;
  document.getElementById('btn-pin').classList.toggle('active', pinned);
}

async function saveSettings() {
  const startHour = parseInt(document.getElementById('start-hour').value) || 8;
  const endHour = parseInt(document.getElementById('end-hour').value) || 22;
  const config = { ...Store.config, startHour, endHour };
  await Store.saveConfig(config);
  renderTimeline();
}

function isEditing() {
  const active = document.activeElement;
  return active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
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
    if (!pinned && !connDragging && !dragSelecting && !taskDragging && !edgeResizing && !edgeDragging && !isEditing()) {
      WindowControl.scheduleCollapse();
    }
  });
}

function startTimeUpdater() {
  setInterval(() => {
    positionTimeIndicator();
  }, 30000);
  // Full re-render every minute
  setInterval(() => renderTimeline(), 60000);
}

// --- Date display & picker ---

function formatDateLabel(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${days[d.getDay()]} ${months[d.getMonth()]} ${d.getDate()}`;
}

function updateDateLabel() {
  const el = document.getElementById('current-date');
  if (el) {
    el.textContent = formatDateLabel(currentDate);
    const today = Store.todayStr();
    el.classList.toggle('is-today', currentDate === today);
  }
}

async function switchDate(dateStr) {
  currentDate = dateStr;
  updateDateLabel();
  await Store.loadTasks(currentDate);
  renderTimeline();
  updateExpandWidth();
}

function buildDatepicker() {
  const picker = document.getElementById('datepicker');
  const d = new Date(currentDate + 'T00:00:00');
  const year = d.getFullYear();
  const month = d.getMonth();

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = Store.todayStr();

  const months = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  let html = '<div class="dp-header">';
  html += `<button class="dp-nav" id="dp-prev">&#9664;</button>`;
  html += `<span class="dp-title">${months[month]} ${year}</span>`;
  html += `<button class="dp-nav" id="dp-next">&#9654;</button>`;
  html += '</div>';
  html += '<div class="dp-grid">';
  html += '<div class="dp-day-header">Su</div><div class="dp-day-header">Mo</div><div class="dp-day-header">Tu</div>';
  html += '<div class="dp-day-header">We</div><div class="dp-day-header">Th</div><div class="dp-day-header">Fr</div>';
  html += '<div class="dp-day-header">Sa</div>';

  for (let i = 0; i < firstDay; i++) {
    html += '<div class="dp-cell empty"></div>';
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    let cls = 'dp-cell';
    if (ds === currentDate) cls += ' selected';
    if (ds === today) cls += ' today';
    html += `<div class="${cls}" data-date="${ds}">${day}</div>`;
  }

  html += '</div>';
  html += `<div class="dp-footer"><button class="dp-today-btn" id="dp-today">Today</button></div>`;
  picker.innerHTML = html;

  picker.querySelector('#dp-prev').addEventListener('click', (e) => {
    e.stopPropagation();
    const prev = new Date(year, month - 1, 1);
    const ds = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-01`;
    currentDate = ds;
    buildDatepicker();
  });

  picker.querySelector('#dp-next').addEventListener('click', (e) => {
    e.stopPropagation();
    const next = new Date(year, month + 1, 1);
    const ds = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
    currentDate = ds;
    buildDatepicker();
  });

  picker.querySelector('#dp-today').addEventListener('click', (e) => {
    e.stopPropagation();
    closeDatepicker();
    switchDate(Store.todayStr());
  });

  picker.querySelectorAll('.dp-cell:not(.empty)').forEach(cell => {
    cell.addEventListener('click', (e) => {
      e.stopPropagation();
      closeDatepicker();
      switchDate(cell.dataset.date);
    });
  });
}

function openDatepicker() {
  const picker = document.getElementById('datepicker');
  if (picker.classList.contains('visible')) {
    closeDatepicker();
    return;
  }
  buildDatepicker();
  picker.classList.add('visible');
  setTimeout(() => {
    document.addEventListener('click', closeDatepickerOnOutside, { once: true });
  }, 0);
}

function closeDatepicker() {
  document.getElementById('datepicker').classList.remove('visible');
}

function closeDatepickerOnOutside(e) {
  if (!e.target.closest('#datepicker') && !e.target.closest('#current-date')) {
    closeDatepicker();
  }
}

// --- Global tasks ---

function renderGlobalTasks() {
  const list = document.getElementById('global-tasks-list');
  if (!list) return;
  list.innerHTML = '';

  const tasks = Store.globalTasks ? Store.globalTasks.tasks : [];
  const visibleTasks = tasks.filter(t => !t.completed);

  for (const task of visibleTasks) {
    const item = document.createElement('div');
    item.className = 'global-task-item';
    item.dataset.taskId = task.id;

    const dot = document.createElement('div');
    dot.className = 'global-task-dot';

    const title = document.createElement('span');
    title.className = 'global-task-title';
    title.textContent = task.title;

    item.appendChild(dot);
    item.appendChild(title);

    // Hover tooltip for details
    if (task.details) {
      item.addEventListener('mouseenter', (e) => showTooltip(e, task.details));
      item.addEventListener('mouseleave', hideTooltip);
      item.addEventListener('mousemove', moveTooltip);
    }

    // Double-click to edit title
    item.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      startGlobalTitleEdit(title, task.id);
    });

    // Right-click context menu
    item.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      showGlobalContextMenu(e.clientX, e.clientY, task.id);
    });

    list.appendChild(item);
  }
}

function startGlobalTitleEdit(titleEl, taskId) {
  const task = Store.globalTasks.tasks.find(t => t.id === taskId);
  if (!task) return;

  const textarea = document.createElement('textarea');
  textarea.className = 'title-edit';
  textarea.value = task.title;
  textarea.rows = Math.max(task.title.split('\n').length, 1);
  titleEl.replaceWith(textarea);
  textarea.focus();
  textarea.select();

  let done = false;
  async function commit() {
    if (done) return;
    done = true;
    const newTitle = textarea.value.trim();
    if (newTitle && newTitle !== task.title) {
      await Store.updateGlobalTask(taskId, { title: newTitle });
    }
    renderGlobalTasks();
  }

  textarea.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { done = true; renderGlobalTasks(); }
  });
  textarea.addEventListener('blur', commit);
}

function showGlobalContextMenu(x, y, taskId) {
  closeContextMenu();

  const task = Store.globalTasks.tasks.find(t => t.id === taskId);
  if (!task) return;

  const menu = document.createElement('div');
  menu.className = 'context-menu';
  menu.style.left = x + 'px';
  menu.style.top = y + 'px';
  menu.id = 'context-menu';

  const completeItem = document.createElement('div');
  completeItem.className = 'menu-item';
  completeItem.textContent = 'Complete';
  completeItem.addEventListener('click', async () => {
    await Store.toggleGlobalTask(taskId);
    closeContextMenu();
    renderGlobalTasks();
  });
  menu.appendChild(completeItem);

  const detailsItem = document.createElement('div');
  detailsItem.className = 'menu-item';
  detailsItem.textContent = 'Edit Details';
  detailsItem.addEventListener('click', () => {
    closeContextMenu();
    showDetailsEditor(taskId, 'global');
  });
  menu.appendChild(detailsItem);

  const deleteItem = document.createElement('div');
  deleteItem.className = 'menu-item danger';
  deleteItem.textContent = 'Delete';
  deleteItem.addEventListener('click', async () => {
    await Store.deleteGlobalTask(taskId);
    closeContextMenu();
    renderGlobalTasks();
  });
  menu.appendChild(deleteItem);

  document.body.appendChild(menu);

  setTimeout(() => {
    document.addEventListener('click', closeContextMenu, { once: true });
  }, 0);
}

function setupGlobalTasks() {
  const toggle = document.getElementById('global-tasks-toggle');
  const body = document.getElementById('global-tasks-body');
  const arrow = document.getElementById('global-tasks-arrow');
  const addBtn = document.getElementById('global-tasks-add-btn');

  toggle.addEventListener('click', (e) => {
    if (e.target === addBtn) return;
    globalTasksCollapsed = !globalTasksCollapsed;
    body.classList.toggle('collapsed', globalTasksCollapsed);
    arrow.textContent = globalTasksCollapsed ? '\u25B6' : '\u25BC';
  });

  addBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    // Expand if collapsed
    if (globalTasksCollapsed) {
      globalTasksCollapsed = false;
      body.classList.remove('collapsed');
      arrow.textContent = '\u25BC';
    }
    showPinnedTaskInput();
  });
}

function showPinnedTaskInput() {
  const list = document.getElementById('global-tasks-list');
  // Don't add if one already exists
  if (list.querySelector('.pinned-task-input')) return;

  const wrapper = document.createElement('div');
  wrapper.className = 'global-task-item pinned-task-input';

  const dot = document.createElement('div');
  dot.className = 'global-task-dot';

  const input = document.createElement('input');
  input.className = 'title-edit';
  input.type = 'text';
  input.placeholder = 'New task...';

  wrapper.appendChild(dot);
  wrapper.appendChild(input);
  list.appendChild(wrapper);
  input.focus();

  let committed = false;
  async function commit() {
    if (committed) return;
    committed = true;
    const title = input.value.trim();
    if (title) {
      await Store.addGlobalTask(title);
    }
    renderGlobalTasks();
  }

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commit();
    if (e.key === 'Escape') { committed = true; renderGlobalTasks(); }
  });
  input.addEventListener('blur', () => setTimeout(commit, 100));
}

function applyStripColor(hex, opacity) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  document.querySelector('.strip').style.background = `rgba(${r},${g},${b},${opacity})`;
}

function setupEdgeResize() {
  const handle = document.getElementById('resize-edge');
  if (!handle) return;

  handle.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    edgeDragging = true;
    edgeDragStartX = e.screenX;
    edgeDragStartWidth = WindowControl.expandedWidth;
    handle.classList.add('active');
    document.body.classList.add('edge-resizing');
  });

  document.addEventListener('mousemove', (e) => {
    if (!edgeDragging) return;
    const delta = e.screenX - edgeDragStartX;
    const newWidth = Math.min(Math.max(edgeDragStartWidth + delta, 280), 600);
    WindowControl.expandedWidth = newWidth;
    window.__TAURI__.core.invoke('set_window_rect', { width: newWidth, height: WindowControl.screenHeight });
  });

  document.addEventListener('mouseup', async () => {
    if (!edgeDragging) return;
    edgeDragging = false;
    document.getElementById('resize-edge')?.classList.remove('active');
    document.body.classList.remove('edge-resizing');
    // Persist the new width
    await Store.saveConfig({ ...Store.config, expandWidth: WindowControl.expandedWidth });
    // Sync settings slider
    const expandWidthInput = document.getElementById('expand-width');
    const expandWidthLabel = document.getElementById('expand-width-label');
    if (expandWidthInput) {
      expandWidthInput.value = WindowControl.expandedWidth;
      expandWidthLabel.textContent = WindowControl.expandedWidth + 'px';
    }
  });
}

// --- Init ---

async function init() {
  const config = await Store.loadConfig();
  await WindowControl.init(config);
  await Store.loadTasks(currentDate);
  await Store.loadGlobalTasks();

  const stripColor = config.stripColor || '#3c3c5a';
  const stripOpacity = config.stripOpacity != null ? config.stripOpacity : 0.3;

  document.body.classList.add('collapsed');
  applyStripColor(stripColor, stripOpacity);
  setupWindowBehavior();
  setupEdgeResize();
  startTimeUpdater();

  // Date label
  updateDateLabel();
  document.getElementById('current-date').addEventListener('click', (e) => {
    e.stopPropagation();
    openDatepicker();
  });

  // Settings
  document.getElementById('btn-settings').addEventListener('click', toggleSettings);
  document.getElementById('btn-pin').addEventListener('click', togglePin);
  document.getElementById('btn-close').addEventListener('click', () => {
    window.__TAURI__.core.invoke('close_app');
  });
  document.getElementById('start-hour').value = config.startHour;
  document.getElementById('end-hour').value = config.endHour;
  document.getElementById('start-hour').addEventListener('change', saveSettings);
  document.getElementById('end-hour').addEventListener('change', saveSettings);

  const stripColorInput = document.getElementById('strip-color');
  const stripOpacityInput = document.getElementById('strip-opacity');
  const stripOpacityLabel = document.getElementById('strip-opacity-label');

  stripColorInput.value = stripColor;
  stripOpacityInput.value = Math.round(stripOpacity * 100);
  stripOpacityLabel.textContent = Math.round(stripOpacity * 100) + '%';

  function getCurrentStrip() {
    const c = stripColorInput.value;
    const o = parseInt(stripOpacityInput.value) / 100;
    return { color: c, opacity: o };
  }

  stripColorInput.addEventListener('input', () => {
    const s = getCurrentStrip();
    applyStripColor(s.color, s.opacity);
  });
  stripColorInput.addEventListener('change', async () => {
    const s = getCurrentStrip();
    await Store.saveConfig({ ...Store.config, stripColor: s.color });
  });

  stripOpacityInput.addEventListener('input', () => {
    const s = getCurrentStrip();
    stripOpacityLabel.textContent = Math.round(s.opacity * 100) + '%';
    applyStripColor(s.color, s.opacity);
  });
  stripOpacityInput.addEventListener('change', async () => {
    const s = getCurrentStrip();
    await Store.saveConfig({ ...Store.config, stripOpacity: s.opacity });
  });

  // Width setting
  const expandWidthInput = document.getElementById('expand-width');
  const expandWidthLabel = document.getElementById('expand-width-label');
  expandWidthInput.value = WindowControl.expandedWidth;
  expandWidthLabel.textContent = WindowControl.expandedWidth + 'px';

  expandWidthInput.addEventListener('input', () => {
    const w = parseInt(expandWidthInput.value);
    expandWidthLabel.textContent = w + 'px';
  });
  expandWidthInput.addEventListener('change', async () => {
    const w = parseInt(expandWidthInput.value);
    WindowControl.expandedWidth = w;
    if (!WindowControl.collapsed) {
      window.__TAURI__.core.invoke('set_window_rect', { width: w, height: WindowControl.screenHeight });
    }
    await Store.saveConfig({ ...Store.config, expandWidth: w });
  });

  // Global tasks
  setupGlobalTasks();
  renderGlobalTasks();

  // Listen for global F2 shortcut from Rust
  window.__TAURI__.event.listen('global-toggle', async () => {
    if (WindowControl.collapsed) {
      updateExpandWidth();
      await WindowControl.expand(WindowControl.expandedWidth);
      renderTimeline();
    } else {
      deselectTask();
      await WindowControl.collapse();
    }
  });
}

// --- Global keyboard shortcuts ---
document.addEventListener('keydown', async (e) => {
  // Don't handle keys when editing text
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

  // Delete key — delete selected task
  if (e.key === 'Delete' && selectedTaskId) {
    await Store.deleteTask(selectedTaskId);
    selectedTaskId = null;
    renderTimeline();
    updateExpandWidth();
    return;
  }
});

// Click on empty area deselects task
document.addEventListener('click', (e) => {
  if (!e.target.closest('.task-block') && !e.target.closest('.context-menu')) {
    deselectTask();
  }
});

init();
