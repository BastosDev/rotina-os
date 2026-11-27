# Rotina OS — Sistema Pessoal Local-First (Pós-Graduação 2028+)

Aplicativo leve e 100% local feito sob medida para conectar seu dia a dia no **IFBA**, preparação para **Estágio em Dados**, **Física Computacional**, **Idiomas (EN/JP)** e **Saúde/Treino** ao objetivo principal: **Mestrado/Pós-Graduação Internacional em 2028+**.

---

## Como Rodar (Windows 11 e Linux / Parrot OS)

### Windows 11
1. Dê um duplo clique em `start.bat` (ou execute no terminal dentro de `rotina-os/`):
   ```powershell
   .\start.bat
   ```
2. Ele cria automaticamente o `.venv` (se ainda não existir), compila o front-end (se precisar), abre o navegador e sobe em `http://localhost:8000`.

### Linux (Parrot OS)
1. Garanta `python3`, `python3-venv` e `nodejs`/`npm` instalados na primeira execução:
   ```bash
   sudo apt update && sudo apt install -y python3 python3-venv nodejs npm
   ```
2. Dê permissão de execução e rode:
   ```bash
   chmod +x start.sh
   ./start.sh
   ```
3. Acesse `http://localhost:8000` no navegador.

---

## Como Funciona a Integração Real com seus `.md`

- **Fonte única da verdade:** Todos os arquivos `.md` na pasta raiz (`Todo Dia/`, `1xPorSem/`, `1x por mês/` e raiz) são lidos dinamicamente pelo motor `markdown_engine.py`.
- **Write-back seguro (Git-friendly):** Ao marcar `[x]` ou desmarcar `[ ]` na aba **Roadmaps .md** ou em blocos vinculados na aba **Hoje / Semana**, o sistema altera **somente** `[ ]` ↔ `[x]` naquela linha exata do `.md`, preservando marcadores (`*` ou `-`), indentação, fórmulas LaTeX e quebras de linha (`CRLF`/`LF`).
- **Brain Dump (`inbox.md`):** Qualquer ideia digitada no campo superior ou no atalho `Ctrl+K` vai direto para `Todo Dia/inbox.md` em menos de 3 segundos.

### Como Adicionar Novos `.md` no Futuro
1. Basta criar qualquer arquivo `.md` com títulos (`#`, `##`) e checklists (`* [ ]` ou `- [ ]`) em `Todo Dia/`, `1xPorSem/`, `1x por mês/` ou na raiz do workspace.
2. Clique em **Sincronizar** na aba *Roadmaps .md* — o arquivo aparece automaticamente classificado nos 5 pilares.

---

## Atalhos de Teclado

| Atalho | Ação |
|---|---|
| `1` – `5` | Alternar entre *Hoje*, *Semana*, *Roadmaps .md*, *Plano Pós-Grad* e *Métricas* |
| `Ctrl + K` | Abrir Paleta de Comandos (buscar qualquer `.md`, agendar para Hoje ou Brain Dump) |
| `Espaço` | Iniciar / Pausar o Timer Pomodoro na aba *Hoje* |

---

## Rodar Testes Automatizados

```bash
cd rotina-os/backend
.venv/Scripts/pytest.exe -v   # Windows
# ou: .venv/bin/pytest -v      # Linux
```
