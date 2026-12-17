import { Plugin, MarkdownView, WorkspaceLeaf } from 'obsidian';
import { AgentCLIPluginSettings, mergeSettings } from './settings/settings';
import { TerminalView, AGENT_TERMINAL_VIEW } from './terminal/TerminalView';
import { SettingTab } from './settings/SettingTab';

export default class AgentCLIPlugin extends Plugin {
  settings: AgentCLIPluginSettings;

  async onload() {
    // Load settings
    await this.loadSettings();

    // Register the terminal view
    this.registerView(
      AGENT_TERMINAL_VIEW,
      (leaf) => new TerminalView(leaf, this)
    );

    this.registerEvent(this.app.workspace.on('quit', () => this.stopAgents()));

    // Add sidebar button with robot icon (appears in right sidebar after Outline)
    this.addRibbonIcon('bot', 'Agent Terminal', () => {
      this.activateView();
    });

    // Add commands
    this.addCommand({
      id: 'open-terminal',
      name: 'Open Agent Terminal',
      callback: () => {
        this.activateView();
      },
    });

    this.addCommand({
      id: 'send-to-terminal',
      name: 'Send selection to terminal',
      editorCallback: (editor, view) => {
        const selection = editor.getSelection();
        if (selection) {
          this.sendToTerminal(selection);
        }
      },
    });

    // Add command to switch agent
    this.addCommand({
      id: 'switch-agent',
      name: 'Switch Agent',
      callback: async () => {
        const leaves = this.app.workspace.getLeavesOfType(AGENT_TERMINAL_VIEW);
        if (leaves.length > 0) {
          const view = leaves[0].view as TerminalView;
          await view.openAgentSelector();
        }
      },
    });

    // Add command to restart agent
    this.addCommand({
      id: 'restart-agent',
      name: 'Restart Agent',
      callback: async () => {
        const leaves = this.app.workspace.getLeavesOfType(AGENT_TERMINAL_VIEW);
        if (leaves.length > 0) {
          const view = leaves[0].view as TerminalView;
          await view.restartAgent();
        }
      },
    });

    // Add command to send current file
    this.addCommand({
      id: 'send-current-file',
      name: 'Send Current File to Agent',
      callback: async () => {
        const leaves = this.app.workspace.getLeavesOfType(AGENT_TERMINAL_VIEW);
        if (leaves.length > 0) {
          const view = leaves[0].view as TerminalView;
          await view.sendCurrentFile();
        }
      },
    });

    // Add settings tab
    this.addSettingTab(new SettingTab(this.app, this));
  }

  onunload() {
    this.stopAgents();
    this.app.workspace.detachLeavesOfType(AGENT_TERMINAL_VIEW);
  }

  private stopAgents(): void {
    for (const leaf of this.app.workspace.getLeavesOfType(AGENT_TERMINAL_VIEW)) {
      (leaf.view as TerminalView).stopAgent();
    }
  }

  async loadSettings() {
    this.settings = mergeSettings(await this.loadData());
  }

  async saveSettings() {
    this.settings = mergeSettings(this.settings);
    await this.saveData(this.settings);
    for (const leaf of this.app.workspace.getLeavesOfType(AGENT_TERMINAL_VIEW)) {
      (leaf.view as TerminalView).updateSettings();
    }
  }

  async activateView() {
    const { workspace } = this.app;

    // Try to get existing leaf or create new one
    let leaf: WorkspaceLeaf | null = null;
    const existingLeaves = workspace.getLeavesOfType(AGENT_TERMINAL_VIEW);

    if (existingLeaves.length > 0) {
      leaf = existingLeaves[0];
    } else {
      // Try to get right leaf without creating new one (will reuse existing if available)
      leaf = workspace.getRightLeaf(false);

      if (leaf) {
        // Check if it's already our view
        if (leaf.view && leaf.view.getViewType() === AGENT_TERMINAL_VIEW) {
          // Already our view, do nothing
        } else {
          // Replace with our terminal view
          await leaf.setViewState({
            type: AGENT_TERMINAL_VIEW,
            active: true,
          });
        }
      } else {
        // No existing leaf, create new one
        leaf = workspace.getRightLeaf(true);
        if (leaf) {
          await leaf.setViewState({
            type: AGENT_TERMINAL_VIEW,
            active: true,
          });
        }
      }
    }

    if (leaf) {
      await workspace.revealLeaf(leaf);
      if (leaf.view instanceof TerminalView) leaf.view.onResize();
    }
  }

  async sendToTerminal(text: string) {
    await this.activateView();
    const leaves = this.app.workspace.getLeavesOfType(AGENT_TERMINAL_VIEW);
    if (leaves.length > 0) {
      await (leaves[0].view as TerminalView).sendToAgent(text);
    }
  }

  getCurrentFileContent(): Promise<string> {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) return Promise.resolve('');

    return this.app.vault.read(activeFile);
  }

  getCurrentFilePath(): string {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile) return '';

    return activeFile.path;
  }

  getSelectedText(): string {
    const activeView = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (activeView) {
      return activeView.editor.getSelection();
    }
    return '';
  }
}
