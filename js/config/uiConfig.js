/**
 * Dados da interface moderna (pacote Free Basic Pixel Art UI for RPG).
 *
 * Os PNGs originais ficam intactos em `assets/ui/` e são recortados por CSS
 * (sprites) ou usados como textura de fundo; nenhum pixel é editado. Este
 * arquivo centraliza caminhos, grade de ícones e coordenadas dos botões para
 * que CSS, HUD e testes concordem.
 *
 * Licença: CraftPix File Licenses (uso em projetos gratuitos/comerciais;
 * proibido redistribuir os PNGs-fonte isoladamente). Ver `assets/ui/CREDITS.md`.
 */

/** Caminhos dos PNGs originais usados pela interface (relativos à raiz). */
export const UI_ASSETS = Object.freeze({
  icons: 'assets/ui/Icons.png',
  buttons: 'assets/ui/Buttons.png',
  inventory: 'assets/ui/Inventory.png',
});

/** Grade da folha `Icons.png`: 6 colunas × 19 linhas de ícones 16×16. */
export const UI_ICON_GRID = Object.freeze({
  columns: 6,
  rows: 19,
  size: 16,
  sheetWidth: 96,
  sheetHeight: 304,
});

/** Ícones usados (coluna/linha na grade 16×16 e rótulo acessível). */
export const UI_ICONS = Object.freeze({
  inventory: Object.freeze({ col: 2, row: 0, label: 'Inventário' }),
  character: Object.freeze({ col: 2, row: 3, label: 'Personagem' }),
  settings: Object.freeze({ col: 5, row: 3, label: 'Configurações' }),
  close: Object.freeze({ col: 4, row: 2, label: 'Fechar' }),
  cancel: Object.freeze({ col: 4, row: 2, label: 'Cancelar ordem' }),
  zoomIn: Object.freeze({ col: 2, row: 4, label: 'Aproximar câmera' }),
  zoomOut: Object.freeze({ col: 3, row: 4, label: 'Afastar câmera' }),
  center: Object.freeze({ col: 4, row: 3, label: 'Centralizar câmera' }),
  debug: Object.freeze({ col: 0, row: 4, label: 'Painel de depuração' }),
  shield: Object.freeze({ col: 0, row: 3, label: 'Defesa' }),
});

/** Recortes dos botões em `Buttons.png` (estados normal e realçado). */
export const UI_BUTTON_SPRITES = Object.freeze({
  square: Object.freeze({
    width: 22,
    height: 23,
    normal: Object.freeze({ x: 13, y: 12 }),
    active: Object.freeze({ x: 109, y: 12 }),
  }),
  wide: Object.freeze({
    width: 56,
    height: 12,
    normal: Object.freeze({ x: 13, y: 418 }),
    active: Object.freeze({ x: 173, y: 418 }),
  }),
});

/** Janela vazia de `Inventory.png` usada como faixa decorativa de título. */
export const UI_WINDOW_SPRITE = Object.freeze({
  sheetWidth: 336,
  sheetHeight: 160,
  window: Object.freeze({ x: 7, y: 0, width: 98, height: 101 }),
  headerHeight: 14,
});

/** Paleta extraída dos PNGs do pacote (usada no CSS para painéis e barras). */
export const UI_PALETTE = Object.freeze({
  green: '#50a978',
  greenLight: '#58c767',
  greenActive: '#68c97e',
  greenDark: '#294040',
  beige: '#e5d6a1',
  beigeDark: '#cda677',
  brown: '#70492a',
  brownDark: '#603928',
  brownDeep: '#3e1f1d',
  inkDark: '#110b00',
  hpTop: '#e46425',
  hpMain: '#d74427',
  hpDark: '#b82b28',
  hpBorder: '#9f2a2f',
  xpMain: '#68c97e',
  xpTop: '#8ce39a',
});

/** Limiares de layout responsivo (px CSS) e alvo mínimo de toque. */
export const UI_BREAKPOINTS = Object.freeze({
  compactMaxWidth: 900,
  portraitMaxWidth: 520,
  shortMaxHeight: 480,
  touchTargetPx: 44,
  touchTargetPreferredPx: 48,
});
