// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

const vscode = require('vscode');

function activate(context) {
  context.subscriptions.push(vscode.commands.registerCommand('archsutra.audit', () => {
    const term = vscode.window.createTerminal('ArchSutra');
    term.sendText('npx --yes archsutra-ai audit . --output arch-report');
    term.show();
  }));
}

function deactivate() {}

module.exports = { activate, deactivate };
