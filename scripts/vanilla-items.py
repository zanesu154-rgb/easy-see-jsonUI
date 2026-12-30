"""Item id -> flat texture path of the game, written to src/vanilla-items.js.

python3 scripts/vanilla-items.py <clone of Mojang/bedrock-samples>
Only ids and paths are written; the pictures stay in the official repository.
"""
import json, os, re, sys

root = sys.argv[1]


def load(path):
    text = open(os.path.join(root, path), encoding="utf-8-sig").read()
    return json.loads(re.sub(r",(\s*[}\]])", r"\1", re.sub(r"^\s*//.*$", "", text, flags=re.M)))


index = open(os.path.join(os.path.dirname(__file__), "../src/official-index.js"), encoding="utf-8").read()
files = {path[:-4] for path in json.loads(index[index.index("=") + 1:].rstrip().rstrip(";"))["paths"] if path.endswith(".png")}
items = load("resource_pack/textures/item_texture.json")["texture_data"]
terrain = load("resource_pack/textures/terrain_texture.json")["texture_data"]
blocks = load("resource_pack/blocks.json")
# These hold all their frames below each other, so they are no single picture.
moving = {entry["flipbook_texture"] for entry in load("resource_pack/textures/flipbook_textures.json")}

# The id is current, the file name is from an older version of the game.
WORDS = {
    "baked_potato": "potato_baked", "beef": "beef_raw", "beetroot_seeds": "seeds_beetroot", "bone_meal": "dye_powder_white", "book": "book_normal",
    "bow": "bow_standby", "chest_minecart": "minecart_chest", "chicken": "chicken_raw", "clock": "clock_item", "cocoa_beans": "dye_powder_brown",
    "cod": "fish_raw", "command_block_minecart": "minecart_command_block", "compass": "compass_item", "cooked_beef": "beef_cooked",
    "cooked_chicken": "chicken_cooked", "cooked_cod": "fish_cooked", "cooked_mutton": "mutton_cooked", "cooked_porkchop": "porkchop_cooked",
    "cooked_rabbit": "rabbit_cooked", "crossbow": "crossbow_standby", "empty_map": "map_empty", "enchanted_book": "book_enchanted",
    "enchanted_golden_apple": "apple_golden", "fermented_spider_eye": "spider_eye_fermented", "filled_map": "map_filled", "fire_charge": "fireball",
    "firework_rocket": "fireworks", "firework_star": "fireworks_charge", "glass_bottle": "potion_bottle_empty", "glistering_melon_slice": "melon_speckled",
    "glow_ink_sac": "dye_powder_glow", "golden_apple": "apple_golden", "golden_carrot": "carrot_golden", "golden_horse_armor": "gold_horse_armor",
    "golden_nautilus_armor": "nautilus_armor/gold_nautilus_armor", "golden_spear": "spear/gold_spear", "wooden_spear": "spear/wood_spear",
    "hopper_minecart": "minecart_hopper", "ink_sac": "dye_powder_black", "iron_chain": "chain", "lapis_lazuli": "dye_powder_blue",
    "lingering_potion": "potion_bottle_lingering", "lodestone_compass": "lodestonecompass_item", "melon_seeds": "seeds_melon", "melon_slice": "melon",
    "minecart": "minecart_normal", "mutton": "mutton_raw", "oak_sign": "sign", "poisonous_potato": "potato_poisonous", "popped_chorus_fruit": "chorus_fruit_popped",
    "porkchop": "porkchop_raw", "potion": "potion_bottle_drinkable", "pumpkin_seeds": "seeds_pumpkin", "redstone": "redstone_dust", "slime_ball": "slimeball",
    "splash_potion": "potion_bottle_splash", "sugar_cane": "reeds", "tnt_minecart": "minecart_tnt", "totem_of_undying": "totem",
    "tropical_fish": "fish_clownfish_raw", "tropical_fish_bucket": "bucket_tropical", "tropical_fish_spawn_egg": "spawn_eggs/spawn_egg_tropicalfish",
    "turtle_scute": "turtle_shell_piece", "wheat_seeds": "seeds_wheat", "writable_book": "book_writable", "zombie_pigman_spawn_egg": "spawn_eggs/spawn_egg_zombified_piglin",
}
FORMS = [
    (r"(.+)_spawn_egg", "spawn_eggs/spawn_egg_{}"), (r"golden_(\w+)", "gold_{}"), (r"wooden_(\w+)", "wood_{}"), (r"(\w+)_boat", "boat_{}"),
    (r"(\w+)_sign", "sign_{}"), (r"(\w+)_dye", "dye_powder_{}"), (r"music_disc_(\w+)", "record_{}"), (r"(\w+)_bucket", "bucket_{}"),
    (r"(\w+)_bundle", "bundle_{}"), (r"(\w+)_harness", "harness/harness_{}"),
]


def first(value):
    while isinstance(value, (list, dict)):
        value = value[0] if isinstance(value, list) else value.get("path") or value.get("variations") or value.get("textures")
    return value


def candidates(name):
    yield "textures/items/" + WORDS.get(name, name)
    for pattern, form in FORMS:
        match = re.fullmatch(pattern, name)
        if match:
            for word in (match[1], match[1].replace("light_gray", "silver"), match[1].replace("dark_oak", "darkoak")):
                yield "textures/items/" + form.format(word)
    if name in items:
        yield first(items[name])
    block = blocks.get(name, {})
    face = block.get("carried_textures") or block.get("textures")
    if isinstance(face, dict):
        face = face.get("south") or face.get("side") or face.get("up")
    if face in terrain:
        yield first(terrain[face])
    yield "textures/blocks/" + name


table, missing = {}, []
for entry in load("metadata/vanilladata_modules/mojang-items.json")["data_items"]:
    name = entry["name"].split(":")[1]
    path = next((p for p in candidates(name) if p in files and p not in moving), None)
    # Heads are models; the picture the game lists for them is not their own.
    if path and not re.search("_(skull|head)$", name):
        table[name] = path.removeprefix("textures/")
    else:
        missing.append(name)
with open(os.path.join(os.path.dirname(__file__), "../src/vanilla-items.js"), "w", encoding="utf-8") as out:
    out.write("// Item id -> flat texture path, made by scripts/vanilla-items.py. No asset bytes included.\nexport const vanillaItems=")
    out.write(json.dumps(dict(sorted(table.items())), separators=(",", ":")) + ";\n")
print(len(table), "items; without a picture:", " ".join(missing))
