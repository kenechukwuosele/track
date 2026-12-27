// Read just the named points in a Shortbread v1 vector tile.
// Unknown layers and non-point geometries are deliberately skipped.
const decoder = new TextDecoder();
function numbers(bytes, fields = false) {
  let cursor = 0;
  function read() {
    let value = 0;
    for (let exp = 0; exp < 70 && cursor < bytes.length; exp += 7) {
      const next = bytes[cursor++];
      value += (next & 127) * 2 ** exp;
      if (next < 128) return value;
    }
    throw Error("Invalid tile integer");
  }
  const output = [];
  while (cursor < bytes.length) {
    const key = read();
    if (!fields) {
      output.push(key);
      continue;
    }
    const id = key >>> 3,
      wire = key & 7;
    if (wire === 1 || wire === 5) {
      cursor += wire === 1 ? 8 : 4;
      continue;
    }
    let value;
    if (wire === 0) value = read();
    else if (wire === 2) {
      const length = read();
      if (length > bytes.length - cursor) throw Error("Truncated tile");
      value = bytes.subarray(cursor, cursor + length);
      cursor += length;
    } else throw Error("Invalid field");
    (output[id] ??= []).push(value);
  }
  return output;
}
function string(bytes) {
  return bytes instanceof Uint8Array ? decoder.decode(bytes) : "";
}
const delta = (n) => (n >>> 1) ^ -(n & 1);
export function readPlaces(buffer) {
  const tile = numbers(new Uint8Array(buffer), true);
  const points = [];
  for (const raw of tile[3] ?? []) {
    const layer = numbers(raw, true);
    if (string(layer[1]?.[0]) !== "pois") continue;
    const extent = layer[5]?.[0] ?? 4096;
    const keys = (layer[3] ?? []).map(string);
    const values = (layer[4] ?? []).map((v) =>
      string(numbers(v, true)[1]?.[0]),
    );
    for (const entry of layer[2] ?? []) {
      const f = numbers(entry, true);
      if (f[3]?.[0] !== 1 || !f[2] || !f[4]) continue;
      const tags = numbers(f[2][0]),
        props = Object.create(null);
      for (let i = 0; i + 1 < tags.length; i += 2)
        props[keys[tags[i]]] = values[tags[i + 1]];
      const name = props.name || props["name:en"];
      if (!name) continue;
      const [command, a, b] = numbers(f[4][0]);
      if (command !== 9 || b === undefined) continue;
      const x = delta(a) / extent,
        y = delta(b) / extent;
      if (x >= 0 && y >= 0 && x < 1 && y < 1)
        points.push({
          name,
          kind:
            props.kind ||
            props.amenity ||
            props.tourism ||
            props.leisure ||
            props.shop,
          x,
          y,
        });
    }
  }
  return points;
}
