const out = document.getElementById("out");
function headers() {
  return { authorization: "Bearer " + document.getElementById("session").value, "content-type": "application/json" };
}
document.getElementById("load").onclick = async () => {
  const res = await fetch("/staff/api/overview", { headers: headers() });
  out.textContent = JSON.stringify(await res.json(), null, 2);
};
document.getElementById("save").onclick = async () => {
  const res = await fetch("/staff/api/drafts", {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({
      title: document.getElementById("title").value,
      body: document.getElementById("body").value,
      rubric: "Промпт дня",
      scenario: "wb_card",
    }),
  });
  out.textContent = JSON.stringify(await res.json(), null, 2);
};
