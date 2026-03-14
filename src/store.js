const { invoke } = window.__TAURI__.core;

function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function nextDayStr(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + 1);
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function generateId() {
  return Math.random().toString(36).substring(2, 8);
}

const Store = {
  config: null,
  dayData: null,
  globalTasks: null,

  async loadConfig() {
    this.config = await invoke('load_config');
    return this.config;
  },

  async saveConfig(config) {
    this.config = config;
    await invoke('save_config', { config });
  },

  async loadTasks(date) {
    date = date || todayStr();
    this.dayData = await invoke('load_tasks', { date });
    return this.dayData;
  },

  async saveTasks() {
    if (this.dayData) {
      await invoke('save_tasks', { data: this.dayData });
    }
  },

  async loadGlobalTasks() {
    this.globalTasks = await invoke('load_global_tasks');
    return this.globalTasks;
  },

  async saveGlobalTasks() {
    if (this.globalTasks) {
      await invoke('save_global_tasks', { data: this.globalTasks });
    }
  },

  async addGlobalTask(title) {
    if (!this.globalTasks) this.globalTasks = { tasks: [] };
    const task = {
      id: generateId(),
      title,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    this.globalTasks.tasks.push(task);
    await this.saveGlobalTasks();
    return task;
  },

  async deleteGlobalTask(id) {
    if (!this.globalTasks) return;
    this.globalTasks.tasks = this.globalTasks.tasks.filter(t => t.id !== id);
    await this.saveGlobalTasks();
  },

  async toggleGlobalTask(id) {
    if (!this.globalTasks) return;
    const task = this.globalTasks.tasks.find(t => t.id === id);
    if (task) {
      task.completed = !task.completed;
      task.completedAt = task.completed ? new Date().toISOString() : null;
      await this.saveGlobalTasks();
    }
    return task;
  },

  async updateGlobalTask(id, updates) {
    if (!this.globalTasks) return;
    const task = this.globalTasks.tasks.find(t => t.id === id);
    if (task) {
      Object.assign(task, updates);
      await this.saveGlobalTasks();
    }
    return task;
  },

  async addTask(slot, title, endSlot) {
    if (!this.dayData) return;
    const task = {
      id: generateId(),
      slot,
      endSlot: endSlot || null,
      title,
      completed: false,
      createdAt: new Date().toISOString(),
      deps: [],
    };
    this.dayData.tasks.push(task);
    await this.saveTasks();
    return task;
  },

  async deleteTask(id) {
    if (!this.dayData) return;
    this.dayData.tasks = this.dayData.tasks.filter(t => t.id !== id);
    // Clean up dangling dependency references
    for (const t of this.dayData.tasks) {
      if (t.deps && t.deps.length > 0) {
        t.deps = t.deps.filter(d => d !== id);
      }
    }
    await this.saveTasks();
  },

  async toggleTask(id) {
    if (!this.dayData) return;
    const task = this.dayData.tasks.find(t => t.id === id);
    if (task) {
      task.completed = !task.completed;
      task.completedAt = task.completed ? new Date().toISOString() : null;
      await this.saveTasks();
    }
    return task;
  },

  async updateTask(id, updates) {
    if (!this.dayData) return;
    const task = this.dayData.tasks.find(t => t.id === id);
    if (task) {
      Object.assign(task, updates);
      await this.saveTasks();
    }
    return task;
  },

  async moveTask(id, newSlot) {
    if (!this.dayData) return;
    const task = this.dayData.tasks.find(t => t.id === id);
    if (task) {
      if (task.endSlot) {
        // Preserve duration: calculate offset and shift endSlot too
        // This requires knowing allSlots, so we compute from config
        const config = this.config;
        const slots = [];
        for (let h = config.startHour; h <= config.endHour; h++) {
          slots.push(`${String(h).padStart(2, '0')}:00`);
          if (h < config.endHour) slots.push(`${String(h).padStart(2, '0')}:30`);
        }
        const oldStart = slots.indexOf(task.slot);
        const oldEnd = slots.indexOf(task.endSlot);
        const newStart = slots.indexOf(newSlot);
        if (oldStart !== -1 && oldEnd !== -1 && newStart !== -1) {
          const duration = oldEnd - oldStart;
          const newEnd = newStart + duration;
          task.endSlot = newEnd < slots.length ? slots[newEnd] : null;
        }
      }
      task.slot = newSlot;
      await this.saveTasks();
    }
    return task;
  },

  async addDependency(taskIdA, taskIdB) {
    if (!this.dayData) return;
    const taskA = this.dayData.tasks.find(t => t.id === taskIdA);
    const taskB = this.dayData.tasks.find(t => t.id === taskIdB);
    if (!taskA || !taskB || taskIdA === taskIdB) return;

    // Determine which is the predecessor (earlier slot) and which is the dependent
    const config = this.config;
    const slots = [];
    for (let h = config.startHour; h <= config.endHour; h++) {
      slots.push(`${String(h).padStart(2, '0')}:00`);
      if (h < config.endHour) slots.push(`${String(h).padStart(2, '0')}:30`);
    }
    const idxA = slots.indexOf(taskA.slot);
    const idxB = slots.indexOf(taskB.slot);

    let predId, depTask;
    if (idxA < idxB) {
      predId = taskIdA;
      depTask = taskB;
    } else if (idxB < idxA) {
      predId = taskIdB;
      depTask = taskA;
    } else {
      // Same slot — use createdAt as tiebreaker
      if (taskA.createdAt <= taskB.createdAt) {
        predId = taskIdA;
        depTask = taskB;
      } else {
        predId = taskIdB;
        depTask = taskA;
      }
    }

    if (!depTask.deps) depTask.deps = [];
    if (!depTask.deps.includes(predId)) {
      depTask.deps.push(predId);
      await this.saveTasks();
    }
  },

  async removeDependency(predId, depId) {
    if (!this.dayData) return;
    const depTask = this.dayData.tasks.find(t => t.id === depId);
    if (depTask && depTask.deps) {
      depTask.deps = depTask.deps.filter(d => d !== predId);
      await this.saveTasks();
    }
  },

  async moveTaskToNextDay(id) {
    if (!this.dayData) return;
    const task = this.dayData.tasks.find(t => t.id === id);
    if (!task) return;

    // Load next day's data
    const nextDate = nextDayStr(this.dayData.date);
    const nextDayData = await invoke('load_tasks', { date: nextDate });

    // Clone task to next day (reset completion, strip deps)
    const movedTask = { ...task, deps: [], completed: false, completedAt: null };
    nextDayData.tasks.push(movedTask);
    await invoke('save_tasks', { data: nextDayData });

    // Remove from current day
    this.dayData.tasks = this.dayData.tasks.filter(t => t.id !== id);
    // Clean up dangling dependency references
    for (const t of this.dayData.tasks) {
      if (t.deps && t.deps.length > 0) {
        t.deps = t.deps.filter(d => d !== id);
      }
    }
    await this.saveTasks();
  },

  getTasksForSlot(slot) {
    if (!this.dayData) return [];
    return this.dayData.tasks.filter(t => {
      if (t.slot === slot) return true;
      // Multi-slot: task spans from t.slot to t.endSlot
      if (t.endSlot && t.slot <= slot && slot <= t.endSlot) return true;
      return false;
    });
  },

  isTaskStart(task, slot) {
    return task.slot === slot;
  },

  getTaskSlotCount(task, allSlots) {
    if (!task.endSlot) return 1;
    const startIdx = allSlots.indexOf(task.slot);
    const endIdx = allSlots.indexOf(task.endSlot);
    if (startIdx === -1 || endIdx === -1) return 1;
    return endIdx - startIdx + 1;
  },

  todayStr,
};

export default Store;
