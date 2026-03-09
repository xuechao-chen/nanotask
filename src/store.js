const { invoke } = window.__TAURI__.core;

function todayStr() {
  const d = new Date();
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

  async addTask(slot, title) {
    if (!this.dayData) return;
    const task = {
      id: generateId(),
      slot,
      title,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    this.dayData.tasks.push(task);
    await this.saveTasks();
    return task;
  },

  async deleteTask(id) {
    if (!this.dayData) return;
    this.dayData.tasks = this.dayData.tasks.filter(t => t.id !== id);
    await this.saveTasks();
  },

  async toggleTask(id) {
    if (!this.dayData) return;
    const task = this.dayData.tasks.find(t => t.id === id);
    if (task) {
      task.completed = !task.completed;
      await this.saveTasks();
    }
    return task;
  },

  async moveTask(id, newSlot) {
    if (!this.dayData) return;
    const task = this.dayData.tasks.find(t => t.id === id);
    if (task) {
      task.slot = newSlot;
      await this.saveTasks();
    }
    return task;
  },

  getTasksForSlot(slot) {
    if (!this.dayData) return [];
    return this.dayData.tasks.filter(t => t.slot === slot);
  },

  todayStr,
};

export default Store;
