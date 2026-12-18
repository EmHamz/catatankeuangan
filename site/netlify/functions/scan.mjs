const CATS = ["Makan", "Belanja bulanan", "Transport", "Kesehatan", "Hiburan", "Tagihan", "Lainnya"];

export default async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  let body;
  try { body = await req.json(); } catch { return new Response("Bad request", { status: 400 }); }

  if (!process.env.ACCESS_CODE || body.code !== process.env.ACCESS_CODE) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (typeof body.image !== "string" || !body.image || body.image.length > 5_000_000) {
    return new Response("Bad image", { status: 400 });
  }
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today) ? body.today : new Date().toISOString().slice(0, 10);

  const prompt = `Ini foto nota/struk belanja (kemungkinan dari Jepang, bisa berbahasa Jepang). Baca SEMUA barang di nota. Balas HANYA JSON: {"store":"nama toko","date":"YYYY-MM-DD","total":total akhir sudah termasuk pajak, dalam yen (angka bulat),"items":[{"name":"nama barang, diterjemahkan singkat ke bahasa Indonesia","price":harga barang itu dalam yen (angka bulat),"category":salah satu dari ${JSON.stringify(CATS)}}]}. Kategorikan tiap barang sendiri-sendiri, misalnya roti atau minuman = Makan, sabun atau tisu atau sembako = Belanja bulanan, obat atau vitamin = Kesehatan, pulsa atau tagihan listrik/gas/internet = Tagihan, kereta, bus, taksi, isi saldo IC, atau parkir = Transport. Kalau tahun tidak terbaca pakai ${today.slice(0, 4)}, kalau tanggal tidak terbaca pakai ${today}.`;

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: process.env.CLAUDE_MODEL || "claude-sonnet-5-5",
      max_tokens: 1500,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: body.image } },
          { type: "text", text: prompt },
        ],
      }],
    }),
  });
  if (!r.ok) return new Response("Upstream error", { status: 502 });

  const data = await r.json();
  const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) return new Response("No result", { status: 502 });
  try { JSON.parse(m[0]); } catch { return new Response("Bad result", { status: 502 }); }
  return new Response(m[0], { headers: { "content-type": "application/json" } });
};
