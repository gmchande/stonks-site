// Use the command on the page so copying and selecting it always agree.
document.querySelectorAll("[data-copy]").forEach((box) => {
  const button = box.querySelector(".copy");
  const command = box.querySelector("code");
  button.hidden = false;
  let reset;
  button.addEventListener("click", async () => {
    let copied = false;
    try {
      await navigator.clipboard.writeText(command.textContent);
      copied = true;
    } catch {
      const range = document.createRange();
      range.selectNodeContents(command);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
    }
    button.textContent = copied ? "Copied" : "Selected";
    clearTimeout(reset);
    reset = setTimeout(() => { button.textContent = "Copy"; }, 1600);
    if (copied) window.plausible?.("Install command copied");
  });
});
