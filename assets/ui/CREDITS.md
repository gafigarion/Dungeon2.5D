# Créditos dos recursos de interface

Os arquivos `Icons.png`, `Buttons.png` e `Inventory.png` em `assets/ui/` são
cópias **sem modificação** dos PNGs originais do pacote **Free Basic Pixel Art
UI for RPG** (CraftPix.net).

| Arquivo no projeto | Origem no pacote | Conteúdo usado |
| --- | --- | --- |
| `Icons.png` | `PNG/Icons.png` (96×304) | Grade 6×19 de ícones 16×16 (mochila, personagem, engrenagem, setas, X, escudo etc.) |
| `Buttons.png` | `PNG/Buttons.png` (400×528) | Botões quadrados 22×23 e botões verdes largos 56×12 nos estados normal e realçado |
| `Inventory.png` | `PNG/Inventory.png` (336×160) | Moldura bege/marrom e faixa verde de título da janela de inventário |

Os recortes são feitos por CSS (`background-position`/`background-size` com
`image-rendering: pixelated`), sem editar os PNGs. O restante do pacote
(`Action_panel.png`, `character_panel.png`, `Main_tiles.png`, `Settings.png`,
etc.) não é distribuído no repositório; a paleta de cores foi extraída dos PNGs
para os painéis e barras em `style.css`.

## Licença (CraftPix File Licenses)

Fonte: <https://craftpix.net/file-licenses/> (consultada em dezembro de 2026).
O `License.txt` do pacote contém apenas o link para essa página.

Resumo das condições aplicáveis a produtos gratuitos e pagos:

- **Permitido**: usar, copiar, adaptar e modificar os assets; usar em projetos
  gratuitos e comerciais, sem royalties e em quantidade ilimitada de projetos;
  distribuir os assets **dentro de um jogo/produto final**.
- **Proibido**: revender, redistribuir ou disponibilizar os arquivos-fonte
  (PNG, PSD etc.) ou versões modificadas deles isoladamente, como pacote de
  assets ou biblioteca.

Por isso, apenas os três PNGs usados pela interface ficam em `assets/ui/`,
incorporados ao jogo, e o pacote bruto não é versionado. O crédito ao pacote
original é mantido aqui e no `README.md`.
