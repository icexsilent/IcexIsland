# IcexIsland v0.4.0

Dynamic Island pessoal e leve para Windows construída em **Tauri v2 (Rust)** + **React + TypeScript + Tailwind CSS**, com entalhe superior estilo iPhone, tamanhos configuráveis e mascote animado inspirado no projeto **IcexStream**.

## Download e Instalação (Windows 10/11 64-bit)

1. Baixe o instalador na aba **Releases** (`v0.4.0`) ou diretamente em [`releases/IcexIsland-0.4.0-setup.exe`](releases/IcexIsland-0.4.0-setup.exe).
2. Execute o `IcexIsland-0.4.0-setup.exe`.
   > **Nota do Windows SmartScreen:** por ser um executável independente sem certificado comercial pago, o Windows pode mostrar *"O Windows protegeu o computador"*. Clique em **Mais informações** → **Executar assim mesmo**.
3. Depois de instalado e aberto, encoste o mouse no **topo máximo central** da tela para revelar o entalhe e clique nele para expandir (ou use o ícone na bandeja do sistema).
4. Clique na engrenagem (**Configurações**) para personalizar módulos, widgets da pílula/entalhe, tamanho estendido (**Mini / Compacto / Médio / Grande**), temas e comportamento de auto-ocultar.

## Integração com Claude Code (e outros agentes)

O **IcexIsland** monitora automaticamente processos e arquivos de sessão locais em `%USERPROFILE%\.claude\projects` (além de Codex CLI, Gemini CLI, Antigravity, Aider e OpenCode).

Para receber notificações instantâneas e animações quando o **Claude Code** terminar uma resposta ou precisar de atenção, você pode adicionar os hooks opcionais abaixo no arquivo `%USERPROFILE%\.claude\settings.json`:

```json
{
  "hooks": {
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl.exe -s -X POST http://127.0.0.1:47891/event -H \"Content-Type: application/json\" -d \"{\\\"agent\\\":\\\"Claude Code\\\",\\\"status\\\":\\\"done\\\",\\\"message\\\":\\\"Resposta concluída\\\"}\""
          }
        ]
      }
    ],
    "Notification": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "curl.exe -s -X POST http://127.0.0.1:47891/event -H \"Content-Type: application/json\" -d \"{\\\"agent\\\":\\\"Claude Code\\\",\\\"status\\\":\\\"waiting\\\",\\\"message\\\":\\\"Aguardando sua ação\\\"}\""
          }
        ]
      }
    ]
  }
}
```

*(Também há suporte a aprovação interativa síncrona via `POST http://127.0.0.1:47891/permission` — exemplos prontos para copiar na aba **Agentes > Webhooks locais**.)*

## Principais Funcionalidades

- **Mídia, Volume e Letras**: integração nativa com Windows SMTC, controle de volume master (Core Audio WASAPI) com HUD na ilha, sons de foco/Lo-fi offline (Web Audio) e letras sincronizadas opcionais (LRCLIB).
- **Agenda (Estilo iPhone/Mac)**: widget de Clima adaptativo dia/noite, Calendário mensal interativo e lista de Compromissos/Reuniões com importação `.ics`.
- **Produtividade**: Pomodoro com anel SVG, Tarefas, Notas rápidas e Lembretes (*Feito* / *+10m*).
- **Saúde & Bem-estar**: contador diário de hidratação, descanso de olhos (20-20-20 com contagem regressiva de 20s) e lembretes de alongamento.
- **Ferramentas Nativas**: histórico da área de transferência (Win32), organizador da Área de Trabalho com *Desfazer* e ditado por voz (`pt-BR`).
- **Sistema**: CPU, RAM, discos e status de bateria Win32.
- **100% Modular**: escolha o que aparece no entalhe reduzido, quais abas e sub-recursos ficam visíveis, qual aba abre por padrão, opacidade, tema e tamanho da ilha.

## Desenvolvimento e Build (Windows PowerShell)

```powershell
npm.cmd install
npm.cmd run tauri dev
```

Para gerar o executável e instalador NSIS:

```powershell
npx.cmd tauri build
```
