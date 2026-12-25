// The sign-in page Claude opens when the connector is added.
import "server-only";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(body: string, status: number) {
  const html = `<!doctype html>
<html lang="ka"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Claude-ის დაკავშირება · DG Creator Analytics</title>
<style>
@font-face{font-family:"DG Georgian";src:url("/fonts/georgian-400.ttf") format("truetype");font-weight:400}
@font-face{font-family:"DG Georgian";src:url("/fonts/georgian-700.ttf") format("truetype");font-weight:700}
@font-face{font-family:"DG Caps";src:url("/fonts/bpg-caps.ttf") format("truetype")}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 16px;background:linear-gradient(#faf3e7,#fff);color:#191a1c;font:16px/1.6 "DG Georgian",Arial,sans-serif}
main{width:100%;max-width:440px;background:#fff;border:1px solid #ebddc7;border-radius:18px;padding:28px}
h1{font:400 26px/1.25 "DG Caps","DG Georgian",Arial,sans-serif;margin:0 0 12px}
p{margin:0 0 16px;color:#5f6067}b{color:#191a1c;overflow-wrap:anywhere}
label{display:block;font-weight:700;margin-bottom:6px}
input{width:100%;min-height:52px;border:1.5px solid #ebddc7;border-radius:12px;padding:12px 16px;font-size:16px}
button{width:100%;min-height:48px;margin-top:16px;border:0;border-radius:12px;background:#b73f00;color:#fff;font:700 16px "DG Georgian",Arial,sans-serif;cursor:pointer}
:focus-visible{outline:3px solid #f15b12;outline-offset:2px}
.err{color:#b91c1c;font-weight:700}
</style></head><body><main>${body}</main></body></html>`;
  return new Response(html, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    },
  });
}

export function errorPage(message: string, status: number) {
  return page(`<h1>დაკავშირება ვერ მოხერხდა</h1><p>${esc(message)}</p>`, status);
}

/** `fields` are the OAuth parameters, carried through the form as hidden inputs. */
export function consentPage(redirectUri: string, fields: Record<string, string>, error?: string) {
  const host = new URL(redirectUri).host;
  const local = !redirectUri.startsWith("https:");
  const hidden = Object.entries(fields).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join("");
  return page(
    `<h1>Claude-ის დაკავშირება</h1>
<p>Claude შეძლებს შენი საიტიდან ქივორდების, ნიშისა და ტრენდების მონაცემების წაკითხვას და თამბნეილების შექმნას. თამბნეილი შენს OpenAI-ის ბალანსს ხარჯავს. „ჩემი არხის“ მონაცემებს ვერ ნახავს.</p>
<p>ვიდეოს სტუდიაში Claude ბარათებსა და პრომპტებს შეცვლის, ხოლო იქ დაკავშირებულ YouTube არხებზე ვიდეოს ატვირთავს, დასქეჯულებს და მის მონაცემებს განაახლებს.</p>
<p>წვდომას მიიღებს: <b>${esc(host)}</b>${local ? ". ეს პროგრამა ამ კომპიუტერზეა გაშვებული: გააგრძელე მხოლოდ მაშინ, თუ ახლა თავად აკავშირებ Claude Code-ს." : ""}</p>
<form method="post">${hidden}
<label for="password">პაროლი</label>
<input id="password" name="password" type="password" autocomplete="current-password" required autofocus${error ? ' aria-invalid="true" aria-describedby="err"' : ""}>
${error ? `<p class="err" id="err" role="alert" style="margin:8px 0 0">${esc(error)}</p>` : ""}
<button>დაკავშირება</button></form>`,
    error ? 401 : 200,
  );
}
