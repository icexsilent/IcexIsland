# IcexIsland v0.2.0

Dynamic Island pessoal e leve para Windows construída em **Tauri v2 (Rust)** + **React + TypeScript + Tailwind CSS**, com mascote animado inspirado na logo do projeto **IcexStream**.

## Funcionalidades

- **Mídia, Volume e Letras Sincronizadas**: integração nativa com Windows SMTC, controle de volume master (Core Audio WASAPI) com HUD automático na pílula, letras sincronizadas via LRCLIB e sons de foco/Lo-fi offline (Web Audio).
- **Produtividade & Agenda**: Pomodoro com anel SVG, Tarefas, Notas rápidas, Lembretes com *Feito* / *+10m* e Reuniões com importação `.ics`.
- **Saúde & Bem-estar**: controle diário de hidratação, descanso de olhos (20-20-20 com contagem regressiva de 20s) e lembretes de alongamento.
- **Ferramentas Nativas**: histórico da área de transferência (Win32), organizador da Área de Trabalho com *Desfazer* (`desktop_undo.json`) e ditado por voz (`pt-BR`).
- **Sistema & Clima**: CPU, RAM, discos, bateria Win32 e previsão do tempo (Open-Meteo).
- **Agentes de IA Locais**: monitoramento de Claude Code, Codex CLI, Gemini CLI, Antigravity, Aider e OpenCode + servidor webhook local (`127.0.0.1:47891`) com aprovação interativa (`POST /permission`).

## Desenvolvimento e Build (Windows PowerShell)

```powershell
npm.cmd install
npm.cmd run tauri dev
```

Para gerar o executável e instalador NSIS:

```powershell
npx.cmd tauri build
```
