import * as vscode from 'vscode';
import { WelcomePanel } from './welcomePanel';

export function activate(context: vscode.ExtensionContext): void {
    // Register the command to show the welcome page manually
    const showCommand = vscode.commands.registerCommand('betterWelcome.show', () => {
        WelcomePanel.createOrShow(context);
    });
    context.subscriptions.push(showCommand);

    // Auto-disable the default welcome page on first run
    initializeWelcomeSettings(context);

    // Show the custom welcome page based on startup configuration
    const openOnStartup = vscode.workspace
        .getConfiguration('betterWelcome')
        .get<'noWorkspace' | 'always' | 'never'>('openOnStartup', 'noWorkspace');
    const hasNoWorkspace =
        !vscode.workspace.workspaceFolders || vscode.workspace.workspaceFolders.length === 0;

    if (openOnStartup === 'always' || (openOnStartup === 'noWorkspace' && hasNoWorkspace)) {
        WelcomePanel.createOrShow(context);
    }
}

async function initializeWelcomeSettings(context: vscode.ExtensionContext): Promise<void> {
    const hasInitialized = context.globalState.get<boolean>('welcomeInitialized');

    if (!hasInitialized) {
        const config = vscode.workspace.getConfiguration();
        await config.update('workbench.startupEditor', 'none', vscode.ConfigurationTarget.Global);
        await context.globalState.update('welcomeInitialized', true);
    }
}

export function deactivate(): void {}
