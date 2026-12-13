"""Genera js/alimentos.js desde la base USDA FoodData Central (SR Legacy, dominio público).

Uso:  python construir.py <ruta a FoodData_Central_sr_legacy_food_csv_2018-04.zip>
Descarga: https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip

Los valores nutricionales NO se escriben a mano: salen tal cual del archivo del USDA.
Aquí solo se elige qué alimentos incluir (por su fdc_id), su nombre en español y su grupo.
"""
import csv, io, json, re, sys, zipfile
from pathlib import Path

# (fdc_id, nombre en español, grupo). Los nombres "tipo X" indican el equivalente más cercano del USDA.
SELECCION = [
 # Panes y cereales
 (172675, 'Pan francés (tipo marraqueta)', 'Panes y cereales'),
 (174924, 'Pan de molde blanco', 'Panes y cereales'),
 (172688, 'Pan de molde integral', 'Panes y cereales'),
 (172796, 'Pan de hamburguesa o completo', 'Panes y cereales'),
 (174915, 'Pan pita', 'Panes y cereales'),
 (174987, 'Croissant (medialuna)', 'Panes y cereales'),
 (167535, 'Tortilla de harina (wrap)', 'Panes y cereales'),
 (172746, 'Galletas de agua (soda)', 'Panes y cereales'),
 (168878, 'Arroz blanco cocido', 'Panes y cereales'),
 (169704, 'Arroz integral cocido', 'Panes y cereales'),
 (169737, 'Fideos cocidos', 'Panes y cereales'),
 (168919, 'Tallarines al huevo cocidos', 'Panes y cereales'),
 (168917, 'Quínoa cocida', 'Panes y cereales'),
 (169700, 'Cuscús cocido', 'Panes y cereales'),
 (173904, 'Avena en hojuelas (cruda)', 'Panes y cereales'),
 (174648, 'Cereal de hojuelas de maíz', 'Panes y cereales'),
 (168894, 'Harina de trigo blanca', 'Panes y cereales'),
 # Legumbres y tubérculos
 (170440, 'Papa cocida sin cáscara', 'Legumbres y tubérculos'),
 (168555, 'Puré de papas (con leche y mantequilla)', 'Legumbres y tubérculos'),
 (169264, 'Papas fritas congeladas, al horno', 'Legumbres y tubérculos'),
 (168483, 'Camote al horno', 'Legumbres y tubérculos'),
 (173740, 'Porotos cocidos', 'Legumbres y tubérculos'),
 (172421, 'Lentejas cocidas', 'Legumbres y tubérculos'),
 (173757, 'Garbanzos cocidos', 'Legumbres y tubérculos'),
 (172475, 'Tofu firme', 'Legumbres y tubérculos'),
 # Carnes, pescados y huevos
 (171477, 'Pechuga de pollo asada (sin piel)', 'Carnes, pescados y huevos'),
 (172388, 'Trutro de pollo asado (sin piel)', 'Carnes, pescados y huevos'),
 (173612, 'Trutro corto de pollo asado (con piel)', 'Carnes, pescados y huevos'),
 (171496, 'Pechuga de pavo asada', 'Carnes, pescados y huevos'),
 (174034, 'Carne molida 15% grasa, cocida', 'Carnes, pescados y huevos'),
 (171815, 'Posta (bistec magro) a la plancha', 'Carnes, pescados y huevos'),
 (168240, 'Chuleta de cerdo magra a la parrilla', 'Carnes, pescados y huevos'),
 (173864, 'Jamón laminado', 'Carnes, pescados y huevos'),
 (172968, 'Vienesa (salchicha)', 'Carnes, pescados y huevos'),
 (173859, 'Chorizo crudo', 'Carnes, pescados y huevos'),
 (175168, 'Salmón de cultivo cocido', 'Carnes, pescados y huevos'),
 (171956, 'Pescado blanco cocido (bacalao)', 'Carnes, pescados y huevos'),
 (173709, 'Atún en agua, escurrido', 'Carnes, pescados y huevos'),
 (175139, 'Sardinas en aceite, escurridas', 'Carnes, pescados y huevos'),
 (174217, 'Choritos cocidos', 'Carnes, pescados y huevos'),
 (175180, 'Camarones cocidos', 'Carnes, pescados y huevos'),
 (173424, 'Huevo duro', 'Carnes, pescados y huevos'),
 (173423, 'Huevo frito', 'Carnes, pescados y huevos'),
 # Lácteos
 (171265, 'Leche entera', 'Lácteos'),
 (170872, 'Leche semidescremada (1%)', 'Lácteos'),
 (172446, 'Bebida de soya', 'Lácteos'),
 (171284, 'Yogur natural entero', 'Lácteos'),
 (170894, 'Yogur griego natural descremado', 'Lácteos'),
 (170845, 'Queso mozzarella', 'Lácteos'),
 (173414, 'Queso cheddar (tipo mantecoso)', 'Lácteos'),
 (172179, 'Quesillo / queso cottage', 'Lácteos'),
 (173418, 'Queso crema', 'Lácteos'),
 (171247, 'Queso parmesano rallado', 'Lácteos'),
 (171275, 'Leche condensada', 'Lácteos'),
 (170859, 'Crema para batir', 'Lácteos'),
 (167575, 'Helado de vainilla', 'Lácteos'),
 # Verduras
 (170457, 'Tomate', 'Verduras'),
 (169248, 'Lechuga', 'Verduras'),
 (170393, 'Zanahoria cruda', 'Verduras'),
 (170000, 'Cebolla cruda', 'Verduras'),
 (168409, 'Pepino con cáscara', 'Verduras'),
 (169975, 'Repollo crudo', 'Verduras'),
 (168462, 'Espinaca cruda', 'Verduras'),
 (169967, 'Brócoli cocido', 'Verduras'),
 (170397, 'Coliflor cocida', 'Verduras'),
 (169999, 'Choclo cocido', 'Verduras'),
 (170420, 'Arvejas cocidas', 'Verduras'),
 (169141, 'Porotos verdes cocidos', 'Verduras'),
 (169296, 'Zapallo (butternut) al horno', 'Verduras'),
 (169292, 'Zapallo italiano cocido', 'Verduras'),
 (169146, 'Betarraga cocida', 'Verduras'),
 (170108, 'Pimentón rojo', 'Verduras'),
 (169251, 'Champiñones crudos', 'Verduras'),
 (169988, 'Apio crudo', 'Verduras'),
 (168390, 'Espárragos cocidos', 'Verduras'),
 (168386, 'Alcachofa cocida', 'Verduras'),
 (169230, 'Ajo crudo', 'Verduras'),
 (169094, 'Aceitunas negras', 'Verduras'),
 # Frutas
 (171705, 'Palta', 'Frutas'),
 (171688, 'Manzana con cáscara', 'Frutas'),
 (173944, 'Plátano', 'Frutas'),
 (169097, 'Naranja', 'Frutas'),
 (169118, 'Pera', 'Frutas'),
 (169928, 'Durazno', 'Frutas'),
 (174683, 'Uvas', 'Frutas'),
 (167762, 'Frutillas', 'Frutas'),
 (167765, 'Sandía', 'Frutas'),
 (169092, 'Melón calameño (cantalupo)', 'Frutas'),
 (168153, 'Kiwi', 'Frutas'),
 (169124, 'Piña', 'Frutas'),
 (169949, 'Ciruela', 'Frutas'),
 (171719, 'Cerezas', 'Frutas'),
 (169910, 'Mango', 'Frutas'),
 (167746, 'Limón (pulpa)', 'Frutas'),
 (168165, 'Pasas', 'Frutas'),
 # Frutos secos y semillas
 (170187, 'Nueces', 'Frutos secos y semillas'),
 (170567, 'Almendras', 'Frutos secos y semillas'),
 (173806, 'Maní tostado sin sal', 'Frutos secos y semillas'),
 (172470, 'Mantequilla de maní', 'Frutos secos y semillas'),
 (170554, 'Semillas de chía', 'Frutos secos y semillas'),
 # Grasas, salsas y dulces
 (171413, 'Aceite de oliva', 'Grasas, salsas y dulces'),
 (173410, 'Mantequilla', 'Grasas, salsas y dulces'),
 (172346, 'Margarina', 'Grasas, salsas y dulces'),
 (171009, 'Mayonesa', 'Grasas, salsas y dulces'),
 (168556, 'Kétchup', 'Grasas, salsas y dulces'),
 (172234, 'Mostaza', 'Grasas, salsas y dulces'),
 (170054, 'Salsa de tomate', 'Grasas, salsas y dulces'),
 (169655, 'Azúcar', 'Grasas, salsas y dulces'),
 (169640, 'Miel', 'Grasas, salsas y dulces'),
 (169641, 'Mermelada', 'Grasas, salsas y dulces'),
 (170273, 'Chocolate amargo 70-85%', 'Grasas, salsas y dulces'),
 (172718, 'Galletas rellenas de chocolate', 'Grasas, salsas y dulces'),
 (172697, 'Queque de chocolate (sin cobertura)', 'Grasas, salsas y dulces'),
 (174992, 'Donut glaseada', 'Grasas, salsas y dulces'),
 (169677, 'Papas fritas de bolsa', 'Grasas, salsas y dulces'),
 (170317, 'Pizza de queso', 'Grasas, salsas y dulces'),
 # Bebidas
 (173647, 'Agua', 'Bebidas'),
 (171890, 'Café de grano (sin azúcar)', 'Bebidas'),
 (173227, 'Té (sin azúcar)', 'Bebidas'),
 (174852, 'Bebida cola', 'Bebidas'),
 (174850, 'Bebida cola light/zero', 'Bebidas'),
 (169098, 'Jugo de naranja natural', 'Bebidas'),
 (168746, 'Cerveza', 'Bebidas'),
 (173190, 'Vino tinto', 'Bebidas'),
]

WANT = {'1008': 'kcal', '1003': 'p', '1004': 'g', '1005': 'c', '1079': 'f', '2000': 'a', '1093': 'na'}
UNIDADES = [  # primera palabra de la porción USDA -> nombre en español
 (r'^cup', 'taza'), (r'^(tbsp|tablespoon)', 'cucharada'), (r'^(tsp|teaspoon)', 'cucharadita'),
 (r'^slice', 'rebanada'), (r'^large', 'unidad grande'), (r'^medium', 'unidad mediana'),
 (r'^small', 'unidad pequeña'), (r'^(fruit|item|unit|roll|link|frankfurter|egg|croissant|doughnut|tortilla|cookie|pita)', 'unidad'),
 (r'^fillet', 'filete'), (r'^(chop|steak)', 'porción'), (r'^(piece|pieces)', 'trozo'),
 (r'^(bottle|can) ', 'lata o botella'),
]
# Porciones del USDA que se traducen mal y se quitan o renombran (los gramos nunca se tocan).
QUITAR = {172675: ['1 rebanada'], 171477: ['1 unidad'], 169098: ['1 unidad'], 168165: ['1 unidad pequeña'],
          174924: ['1 taza'], 169124: ['1 unidad']}
RENOMBRAR = {174852: {'1 lata o botella': '1 lata (355 ml)'}, 174850: {'1 lata o botella': '1 botella (473 ml)'},
             173709: {'1 lata o botella': '1 lata grande'}, 175139: {'1 lata o botella': '1 lata'},
             172718: {'3 unidads': '3 unidades'}}
FRAC = {'0.25': '1/4', '0.33': '1/3', '0.5': '1/2', '0.667': '2/3', '0.75': '3/4'}

def portion_name(amount, modifier):
    m = modifier.lower().strip()
    for pat, es in UNIDADES:
        if re.match(pat, m):
            try: a = float(amount)
            except ValueError: return None
            if a == 1: return '1 ' + es
            for k, v in FRAC.items():
                if abs(a - float(k)) < 0.01: return v + ' ' + es
            if a == int(a) and a <= 12: return '%d %s' % (a, {'unidad': 'unidades', 'unidad grande': 'unidades grandes'}.get(es, es + 's'))
            return None
    return None

def main(zpath):
    z = zipfile.ZipFile(zpath)
    def rows(name):
        n = [i for i in z.namelist() if i.endswith('/' + name)][0]
        return csv.DictReader(io.TextIOWrapper(z.open(n), encoding='utf-8'))
    ids = {str(s[0]) for s in SELECCION}
    desc, nut, por = {}, {i: {} for i in ids}, {i: [] for i in ids}
    for r in rows('food.csv'):
        if r['fdc_id'] in ids: desc[r['fdc_id']] = r['description']
    for r in rows('food_nutrient.csv'):
        k = WANT.get(r['nutrient_id'])
        if k and r['fdc_id'] in ids: nut[r['fdc_id']][k] = float(r['amount'])
    for r in rows('food_portion.csv'):
        if r['fdc_id'] in ids:
            name = portion_name(r['amount'], r['modifier'] or '')
            g = float(r['gram_weight'])
            fid = int(r['fdc_id'])
            if name in QUITAR.get(fid, []): continue
            name = RENOMBRAR.get(fid, {}).get(name, name)
            if name and g > 0 and name not in [p[0] for p in por[r['fdc_id']]]:
                por[r['fdc_id']].append([name, round(g, 1)])
    out, faltan = [], []
    for fid, es, grupo in SELECCION:
        k = str(fid)
        if k not in desc or 'kcal' not in nut[k]: faltan.append(fid); continue
        n = nut[k]
        out.append({'id': 'u' + k, 'n': es, 'gr': grupo, 'src': 'USDA ' + k + ': ' + desc[k],
                    'k': n['kcal'], 'p': n.get('p', 0), 'c': n.get('c', 0), 'g': n.get('g', 0),
                    'f': n.get('f'), 'a': n.get('a'), 'na': n.get('na'), 'por': por[k][:4]})
    if faltan: sys.exit('Faltan en el archivo: %s' % faltan)
    dest = Path(__file__).resolve().parent.parent / 'js' / 'alimentos.js'
    dest.write_text('// GENERADO por datos/construir.py desde USDA FoodData Central SR Legacy (abril 2018,\n'
                    '// dominio público). No editar a mano. Valores por 100 g.\n'
                    '// k=kcal p=proteína c=carbohidratos g=grasa f=fibra a=azúcares (g) na=sodio (mg); por=[nombre, gramos]\n'
                    'export const ALIMENTOS = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':'))
                    .replace('},{', '},\n{') + ';\n', encoding='utf-8')
    print(len(out), 'alimentos ->', dest)

if __name__ == '__main__':
    main(sys.argv[1])
