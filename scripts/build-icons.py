# Génère src/lib/components/IconSprite.svelte à partir des icônes Phosphor (regular + fill)
import re
from pathlib import Path

SRC = Path('/home/thomas/.hermes/cache/scratch/mybooks/phcore/package/assets')
OUT = Path('/home/thomas/repos/myBooks/src/lib/components/IconSprite.svelte')

# nom dans l'app -> nom Phosphor
ICONS = {
    'back': 'caret-left', 'chev': 'caret-right', 'down': 'caret-down', 'check': 'check', 'x': 'x',
    'search': 'magnifying-glass', 'eye': 'eye', 'mail': 'envelope-simple', 'lock': 'lock-simple',
    'user': 'user', 'user-circle': 'user-circle', 'users': 'users', 'camera': 'camera',
    'logout': 'sign-out', 'trash': 'trash', 'wifi-off': 'wifi-slash', 'edit': 'pencil-simple',
    'heart': 'heart', 'books': 'books', 'barcode': 'barcode', 'gear': 'gear-six', 'plus': 'plus',
    'sliders': 'sliders-horizontal', 'folder': 'folder-simple', 'stack': 'stack', 'star': 'star',
    'star-half': 'star-half', 'book-open': 'book-open', 'bookmark': 'bookmark-simple',
    'check-circle': 'check-circle', 'x-circle': 'x-circle', 'trophy': 'trophy', 'target': 'target',
    'quotes': 'quotes', 'chart': 'chart-bar', 'import': 'download-simple', 'grid': 'squares-four',
    'rows': 'rows', 'flashlight': 'flashlight', 'external': 'arrow-up-right', 'warning': 'warning',
    'feed': 'newspaper', 'paper-plane': 'paper-plane-tilt', 'dots': 'dots-three',
    'square': 'square', 'check-square': 'check-square', 'lock-open': 'lock-simple-open',
    'shelf': 'books', 'undo': 'arrow-counter-clockwise', 'image': 'image', 'minus': 'minus',
    'keyboard': 'keyboard', 'speaker': 'speaker-high', 'speaker-off': 'speaker-slash',
    'upload': 'upload-simple', 'clock': 'clock', 'book': 'book',
}
# Icônes des dossiers (préfixe f-)
FOLDER = {
    'book': 'book', 'books': 'books', 'heart': 'heart', 'star': 'star', 'sparkle': 'sparkle',
    'moon-stars': 'moon-stars', 'sun': 'sun', 'flower': 'flower', 'tree': 'tree', 'leaf': 'leaf',
    'globe': 'globe-hemisphere-west', 'airplane': 'airplane-tilt', 'mountains': 'mountains',
    'coffee': 'coffee', 'ghost': 'ghost', 'skull': 'skull', 'sword': 'sword', 'magic-wand': 'magic-wand',
    'rocket': 'rocket', 'planet': 'planet', 'brain': 'brain', 'lightbulb': 'lightbulb', 'palette': 'palette',
    'music': 'music-notes', 'film': 'film-strip', 'graduation': 'graduation-cap', 'baby': 'baby',
    'cat': 'cat', 'dog': 'dog', 'crown': 'crown', 'fire': 'fire', 'gift': 'gift', 'house': 'house',
    'briefcase': 'briefcase', 'game': 'game-controller', 'detective': 'detective', 'mask': 'mask-happy',
}
ICONS.update({f'f-{k}': v for k, v in FOLDER.items()})
FILL = {'flashlight', 'check-square', 'heart', 'books', 'users', 'user-circle', 'star', 'star-half', 'search', 'bookmark', 'folder', 'check-circle'}


def inner(kind, name):
    svg = (SRC / kind / (name + ('-fill' if kind == 'fill' else '') + '.svg')).read_text()
    return re.search(r'<svg[^>]*>(.*)</svg>', svg, re.S).group(1)


symbols = []
for key, ph in sorted(ICONS.items()):
    symbols.append(f'\t<symbol id="i-{key}" viewBox="0 0 256 256">{inner("regular", ph)}</symbol>')
    if key in FILL:
        symbols.append(f'\t<symbol id="i-{key}-fill" viewBox="0 0 256 256">{inner("fill", ph)}</symbol>')

OUT.write_text('<!-- Icônes Phosphor (MIT) — généré par scripts/icons, ne pas modifier à la main -->\n'
               '<svg class="sprite" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">\n'
               + '\n'.join(symbols) + '\n</svg>\n')
print(len(symbols), 'symboles')
