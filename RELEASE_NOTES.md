# Release Notes — IcexIsland

Histórico completo de versões, melhorias e correções do **IcexIsland** (Dynamic Island pessoal e modular para Windows 10/11 em **Tauri v2 + React + TypeScript**).

---

## v0.6.0 — Auto-Updater 1-Clique via GitHub Releases & Repositório Público
- **Data:** 11/12/2026
- **GitHub Release:** [v0.6.0](https://github.com/icexsilent/IcexIsland/releases/tag/v0.6.0) · [`IcexIsland-0.6.0-setup.exe`](releases/IcexIsland-0.6.0-setup.exe)

### Novidades e Melhorias
- **Sistema de Atualização Automática (`updater.rs`):**
  - Consulta diretamente a API pública do GitHub Releases (`icexsilent/IcexIsland`) com comparação semântica de versão (`semver`) e verificação de integridade PE (`MZ`) antes da instalação.
  - **Atualização com 1 clique:** baixa o instalador `.exe` da versão mais recente com barra de progresso em tempo real, aplica a atualização silenciosamente (`/S`) e reinicia o **IcexIsland** automaticamente.
  - **Notificação discreta & Bandeja:** verificação automática opcional ao iniciar (`auto_check_updates`), indicador pulsante verde no ícone de Configurações quando houver nova versão, banner rápido nas Configurações e atalho direto **"Verificar atualizações"** no menu da bandeja do sistema.
- **Repositório Público:** `https://github.com/icexsilent/IcexIsland` tornado público para permitir download direto de atualizações pelo app sem necessidade de token.

---

## v0.5.0 — Módulo Dedicado Desktop (Modo Clean, Alfabética e Pastas)
- **Data:** 11/12/2026
- **GitHub Release:** [v0.5.0](https://github.com/icexsilent/IcexIsland/releases/tag/v0.5.0) · [`IcexIsland-0.5.0-setup.exe`](releases/IcexIsland-0.5.0-setup.exe) (`3,36 MB`)

### Novidades e Melhorias
- **Nova aba dedicada `Desktop` (`DesktopTab.tsx`):** promovida para módulo independente com 3 sub-abas configuráveis (`Clean`, `Ordenar`, `Pastas`):
  - **Modo Clean (`clean`):**
    - **Modo Clean Visual:** alterna instantaneamente entre exibir e ocultar todos os ícones da Área de Trabalho do Windows (`SHELLDLL_DefView` `WM_COMMAND 0x7402` + leitura real via `IsWindowVisible(SysListView32)`) sem apagar nenhum arquivo.
    - **Arquivar soltos em pasta única (`_DesktopClean`):** limpa arquivos soltos com 1 clique mantendo atalhos (`.lnk`/`.url`) opcionais e suporte completo a **Desfazer**.
  - **Ordenar Ícones sem criar pastas (`sort`):**
    - Ordenação nativa do Windows Explorer via COM (`IShellWindows` → `IShellBrowser` → `IFolderView2::SetSortColumns`) em **Ordem Alfabética A → Z**, **Z → A**, **Por Tipo**, **Mais Recentes** e **Maior Tamanho**, sem mover arquivos nem criar pastas.
    - Toggles diretos para **Organizar ícones automaticamente** (`FWF_AUTOARRANGE`) e **Alinhar ícones à grade** (`FWF_SNAPTOGRID`).
  - **Organizar em Pastas (`folders`):** organizador por categoria (*Imagens*, *Documentos*, *Vídeos*, *Áudios*, *Compactados*, *Instaladores*, *Código*, *Outros*) com preview e **Desfazer** completo (`desktop_undo.json`).
- **Modularidade completa:** novos toggles em **Configurações > Módulos** (`enable_desktop`, `default_desktop_subtab`, `show_desktop_clean`, `show_desktop_sort`, `show_desktop_folders`), mantendo a aba **Ferramentas** focada em **Clipboard** e **Voz / Ditado**.

---

## v0.4.2 — Entalhe (Notch) em SVG Único Contínuo
- **Data:** 11/12/2026
- **GitHub Release:** [v0.4.2](https://github.com/icexsilent/IcexIsland/releases/tag/v0.4.2) · [`IcexIsland-0.4.2-setup.exe`](releases/IcexIsland-0.4.2-setup.exe) (`3,36 MB`)

### Correções Visuais
- **Notch sem emendas:** substituídos os três elementos separados (`svg + div + svg`) por **uma única forma SVG contínua** (`src/utils/notchPath.ts`) sincronizada a 60fps com a animação de largura/altura, corrigindo a desconexão visual do entalhe esquerdo e garantindo simetria perfeita nos dois lados.

---

## v0.4.1 — Modo Somente Mídia por Padrão
- **Data:** 11/12/2026
- **Commit:** [`dc3000e`](https://github.com/icexsilent/IcexIsland/commit/dc3000e)
- **GitHub Release:** [v0.4.1](https://github.com/icexsilent/IcexIsland/releases/tag/v0.4.1) · [`IcexIsland-0.4.1-setup.exe`](releases/IcexIsland-0.4.1-setup.exe) (`3,36 MB`)

### Novidades e Melhorias
- **Aba Mídia limpa por padrão:** o player de **Sons de Foco / Lo-fi** agora inicia oculto (`show_media_ambient: false`), exibindo somente o player de mídia e o controle de volume.
- **Atalhos rápidos de 1 clique na aba Mídia:** adicionados chips discretos no rodapé (`+ Lo-fi` e `+ Letras`) quando estiverem ocultos, além do botão **Ocultar** no card Lo-fi (que também interrompe o áudio ambiente imediatamente ao ocultar).
- **Ajuste de texto:** rótulo do módulo atualizado para `"Mídia"` em Configurações e placeholder sem mídia atualizado.

---

## v0.4.0 — Módulo Unificado de Agenda, Calendário e Clima (Estilo iPhone/Mac)
- **Data:** 11/12/2026
- **Commit:** [`3083492`](https://github.com/icexsilent/IcexIsland/commit/3083492)
- **GitHub Release:** [v0.4.0](https://github.com/icexsilent/IcexIsland/releases/tag/v0.4.0) · [`IcexIsland-0.4.0-setup.exe`](releases/IcexIsland-0.4.0-setup.exe) (`3,36 MB`)

### Novidades e Melhorias
- **Nova aba dedicada `Agenda` (`AgendaTab.tsx`):**
  - **Widget de Clima (estilo iOS Weather):** gradiente adaptativo dia/noite, temperatura em destaque, ícone climático dinâmico, descrição em PT-BR, mín/máx, umidade, vento e botão de atualização.
  - **Calendário mensal interativo (estilo iPhone/Mac):** navegação entre meses, atalho *Hoje*, destaque circular para o dia atual, indicador luminoso nos dias com compromissos e filtro ao clicar em qualquer dia.
  - **Compromissos / Reuniões:** lista estilo Apple Calendar ("A seguir") com barrinha colorida lateral, formulário inline (`+ Novo`) vinculado à data selecionada, importação `.ics` e botão **Entrar** para links Meet/Zoom/Teams.
- **Separação modular:**
  - Card de **Clima** removido da aba **Sistema** (agora focada em CPU, RAM, Bateria e Armazenamento).
  - Sub-aba **Agenda / Reuniões** removida da aba **Foco** (mantendo Pomodoro, Tarefas, Notas e Avisos).
  - Novos toggles modulares em **Configurações > Módulos**: `enable_agenda`, `show_agenda_weather`, `show_agenda_calendar` e `show_agenda_meetings`.
- **Cabeçalho responsivo:** com mais de 6 abas ativas, exibe o texto apenas da aba selecionada para evitar quebra de linha.

---

## v0.3.1 — Entalhe Estilo iPhone (Notch), Tamanhos Menores & Distribuição
- **Data:** 11/12/2026
- **Commits:** [`337da87`](https://github.com/icexsilent/IcexIsland/commit/337da87) · [`d78dc75`](https://github.com/icexsilent/IcexIsland/commit/d78dc75)
- **GitHub Release:** [v0.3.1](https://github.com/icexsilent/IcexIsland/releases/tag/v0.3.1) · [`IcexIsland-0.3.1-setup.exe`](releases/IcexIsland-0.3.1-setup.exe) (`3,35 MB`)

### Novidades e Melhorias
- **Estilo Entalhe (Notch estilo iPhone) como padrão:** ilha reduzida colada na borda superior da tela (`top_offset: 0`, altura `32px`) com cantos côncavos invertidos (`12×12` SVG) nas extremidades esquerda e direita. Alternável entre **Entalhe (iPhone)** e **Pílula** em **Configurações > Ilha**.
- **Tamanho estendido menor por padrão + 4 presets:** novo padrão **Compacto (`396×322`)** com opções **Mini (`360×276`)**, **Compacto (`396×322`)**, **Médio (`436×376`)** e **Grande (`476×432`)**, além de cabeçalho compacto adaptativo nos modos menores.
- **Distribuição & Documentação:** instalador NSIS publicado em `releases/` + Release do GitHub e guia no `README.md` com aviso do Windows SmartScreen e hooks de integração para **Claude Code**.

---

## v0.3.0 — Central Modular de Configurações
- **Data:** 11/12/2026
- **Commit:** [`18609c5`](https://github.com/icexsilent/IcexIsland/commit/18609c5)

### Novidades e Melhorias
- **Configurações organizadas em 4 sub-abas (`Módulos`, `Pílula`, `Ilha`, `Padrões`):**
  - **Módulos:** definir aba padrão ao abrir, alternar *Lembrar última aba aberta*, mostrar/ocultar qualquer aba principal e qualquer sub-recurso/sub-aba padrão.
  - **Pílula:** ligar/desligar individualmente Mascote Icex, Relógio, Clima, Hidratação, CPU%, Mini HUD de Volume, Música/Lo-fi, Letra na pílula, Status de Agente IA e Contagem de Reunião.
  - **Ilha:** sliders de atraso de auto-ocultamento (`150–2000 ms`), largura da zona no topo (`120–500 px`), opacidade do vidro (`60%–100%`) e 5 temas de borda/destaque (**Gelo**, **Esmeralda**, **Violeta**, **Âmbar**, **Rosa**).
  - **Padrões:** tempos do Pomodoro, meta de água (copos/ml), busca de cidade do Clima e botão **Restaurar padrões** com confirmação.

---

## v0.2.1 — Correção da Área de Trabalho, Auto-Ocultar no Topo e Letras Opcionais
- **Data:** 11/12/2026
- **Commit:** [`20a31ec`](https://github.com/icexsilent/IcexIsland/commit/20a31ec)

### Correções e Melhorias
- **Correção ao clicar na Área de Trabalho:** `is_foreground_fullscreen()` passou a ignorar `GetDesktopWindow()`, `GetShellWindow()` e classes do shell do Windows (`Progman`, `WorkerW`, `Shell_TrayWnd`, `Shell_SecondaryTrayWnd`, `Windows.UI.Core.CoreWindow`, `XamlExplorerHostIslandWindow`, `MultitaskingViewFrame`), impedindo que a ilha sumisse ao clicar no Desktop.
- **Auto-ocultamento fora do topo máximo central (`auto_hide_idle`):** a ilha desliza para fora e fica 100% click-through quando ociosa, reaparecendo ao encostar o mouse na borda superior central (ou automaticamente em alertas, HUD de volume e ditado ativo).
- **Letras opcionais por padrão:** `show_lyrics` e `show_lyrics_in_pill` passaram a iniciar desativadas (`false`), evitando consultas automáticas enquanto desligadas.

---

## v0.2.0 — Suite Completa de Produtividade, Saúde e Utilitários Nativos
- **Data:** 11/12/2026
- **Commit:** [`c5b5098`](https://github.com/icexsilent/IcexIsland/commit/c5b5098) *(commit inicial no repositório)*

### Novidades
- **Saúde & Bem-estar (`WellnessTab.tsx`):** contador diário de hidratação com reset à meia-noite, descanso de olhos **20-20-20** com cronômetro regressivo de 20s e pausas de alongamento.
- **Ferramentas Nativas (`ToolsTab.tsx`, `tools.rs`):**
  - Histórico da Área de Transferência Win32 (`GetClipboardSequenceNumber` + `CF_UNICODETEXT`), busca e fixação de itens.
  - Organizador da Área de Trabalho via `SHGetKnownFolderPath(FOLDERID_Desktop)` com preview por categoria, preservação de atalhos `.lnk`/`.url` e **Desfazer** completo (`desktop_undo.json`).
  - Ditado por Voz (`pt-BR`) com envio rápido para Notas, Tarefas ou Clipboard.
- **Sons de Foco / Lo-fi (`ambientAudio.ts`):** sintetizador Web Audio 100% offline (*Lo-fi Pad*, *Chuva*, *Brown Noise*, *Ártico*).
- **Reuniões & `.ics`:** cadastro e importação de calendários com alerta e botão **Entrar**.
- **Agentes de IA (`POST /permission`):** aprovação interativa síncrona direto no banner da ilha + novas expressões do mascote (`celebrate`, `hydrate`, movimento lateral em `ai`) e atalho `Escape` para recolher.

---

## v0.1.0 — Fundação do Projeto *(Base Inicial pré-Git)*
- **Data:** 11/12/2026

### Base Implementada
- Estrutura inicial **Tauri v2 (Rust) + React + TypeScript + Tailwind CSS v4** (`icex-island`, janela transparente `alwaysOnTop`, `skipTaskbar` e `WS_EX_TOOLWINDOW` para não aparecer no `Alt+Tab`).
- Click-through dinâmico via `GetCursorPos` + `ResizeObserver` e ícone de bandeja (Tray) em PT-BR usando os ícones gerados a partir da logo oficial do **IcexStream**.
- **Mascote Icex (`IcexMascot.tsx`):** SVG original de cubo de gelo hexagonal com o emblema **X** azul-marinho e animações contextuais (`idle`, `music`, `focus`, `ai`, `alert`, `sleep`).
- Integração nativa **Windows SMTC** (Now Playing + controles + capa), **Core Audio WASAPI** (volume master + HUD), **LRCLIB** (letras sincronizadas), **Pomodoro / Tarefas / Notas / Lembretes** persistidos em `state.json`, monitor **CPU / RAM / Discos / Bateria / Open-Meteo** e detector de processos/sessões de **Agentes de IA locais** + webhook `127.0.0.1:47891`.
