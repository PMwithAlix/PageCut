(() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const toast = (message) => {
    const node = $("#toast");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => node.classList.remove("show"), 2300);
  };
  const toFa = (value) => String(value).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

  // Theme preference is intentionally local to this browser.
  const storedTheme = localStorage.getItem("pagecut-guide-theme");
  if (storedTheme === "dark") document.documentElement.dataset.theme = "dark";
  $("#themeToggle").addEventListener("click", () => {
    const dark = document.documentElement.dataset.theme !== "dark";
    if (dark) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    localStorage.setItem("pagecut-guide-theme", dark ? "dark" : "light");
  });

  // Copy buttons.
  $$("[data-copy]").forEach(button => button.addEventListener("click", async () => {
    const target = document.getElementById(button.dataset.copy);
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target.textContent.trim());
      toast("متن پرامپت کپی شد.");
    } catch {
      const range = document.createRange();
      range.selectNodeContents(target);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      toast("متن انتخاب شد؛ Ctrl+C را بزن.");
    }
  }));

  // Starter brief builder.
  $("#generateBrief").addEventListener("click", async () => {
    const values = {
      "نام درس": $("#courseName").value.trim(),
      "نام استاد": $("#profName").value.trim(),
      "موضوع ارائه": $("#topicName").value.trim(),
      "شماره یا نام گروه": $("#teamName").value.trim(),
      "نام اعضای گروه": $("#memberNames").value.trim(),
      "مدت ارائه": $("#duration").value.trim(),
      "تعداد اسلاید": $("#slideCount").value.trim(),
      "محدوده منبع": $("#sourceRange").value.trim(),
      "نوع خروجی": $("#outputType").value.trim()
    };
    const missing = Object.entries(values).filter(([key, value]) => !value).map(([key]) => key);
    const lines = Object.entries(values).map(([key, value]) => key + ": " + (value || "تعیین نشده؛ قبل از ادامه از من سؤال کن و حدس نزن."));
    const prompt = "می‌خواهم برای درس دانشگاهی زیر یک ارائه علمی آماده کنم. این مشخصات را در تمام مراحل همین گفت‌وگو مبنا قرار بده:\\n\\n" +
      lines.join("\\n") +
      "\\n\\nفایل PDF جداشده با PageCut را نیز پیوست می‌کنم. فعلاً فقط مشخصات را بازخوانی کن، موارد ناقص یا مبهم را مشخص کن و اگر اطلاعات ضروری کم است سؤال بپرس. تا وقتی من تأیید نکرده‌ام، وارد تحلیل یا ساخت اسلاید نشو. نام افراد و اطلاعات تکلیف را حدس نزن.";
    $("#briefPrompt").textContent = prompt;
    $("#briefResult").hidden = false;
    $("#briefStatus").textContent = missing.length ? "موارد تکمیل‌نشده: " + missing.join("، ") + " — در پرامپت از مدل خواسته شده حدس نزند." : "مشخصات کامل شد؛ متن آماده کپی است.";
    try {
      await navigator.clipboard.writeText(prompt);
      toast("مشخصات و پرامپت ساخته و کپی شد.");
    } catch {
      toast("پرامپت ساخته شد؛ از دکمه کپی استفاده کن.");
    }
  });

  // Quick quiz.
  $$(".quiz-option").forEach(button => button.addEventListener("click", () => {
    $$(".quiz-option").forEach(item => item.classList.remove("correct", "incorrect"));
    const correct = button.dataset.correct === "true";
    button.classList.add(correct ? "correct" : "incorrect");
    $("#quizFeedback").textContent = correct
      ? "درست است. درخواست دقیق، زمینه و محدودیت را مشخص می‌کند و مرحله کار را کنترل می‌کند."
      : "این درخواست مبهم است. موضوع، تعداد اسلاید، زمان، منبع و نقطه توقف را مشخص نکرده است.";
  }));

  // Lesson completion.
  const lessonBoxes = $$("[data-complete]");
  const progressBar = $("#progressBar");
  const progressText = $("#progressText");
  const saved = JSON.parse(localStorage.getItem("pagecut-guide-completed") || "[]");
  lessonBoxes.forEach(box => {
    box.checked = saved.includes(box.dataset.complete);
    box.addEventListener("change", () => {
      const next = lessonBoxes.filter(item => item.checked).map(item => item.dataset.complete);
      localStorage.setItem("pagecut-guide-completed", JSON.stringify(next));
      updateProgress();
    });
  });
  function updateProgress() {
    const count = lessonBoxes.filter(box => box.checked).length;
    progressBar.style.width = (count / lessonBoxes.length * 100) + "%";
    progressText.textContent = toFa(count) + " از " + toFa(lessonBoxes.length);
  }
  updateProgress();

  // Final checklist visual state.
  $$("#finalChecklist input").forEach(input => {
    const label = input.closest("label");
    input.addEventListener("change", () => label.classList.toggle("checked", input.checked));
  });

  // Copy the reusable sequence.
  $("#copyAll").addEventListener("click", async () => {
    const text = [
      "مسیر ساخت ارائه دانشگاهی با کمک هوش مصنوعی",
      "۱. مشخصات ارائه: درس، استاد، موضوع، گروه، اعضا، زمان، تعداد اسلاید و محدوده منبع",
      "۲. آماده‌سازی PDF محدود با PageCut و بازبینی صفحات",
      "۳. بررسی فایل و اعلام صفحات/بخش‌های ناخوانا",
      "۴. استخراج محتوا همراه ارجاع دقیق به صفحات",
      "۵. برنامه‌ریزی اسلایدها و توقف برای تأیید",
      "۶. ساخت اسلایدها پس از تأیید",
      "۷. متن سخنرانی، پرسش‌وپاسخ و تقسیم کار گروهی",
      "۸. کنترل علمی، منابع، زمان‌بندی و تمرین",
      "",
      $("#starterPrompt").textContent.trim()
    ].join("\\n");
    try {
      await navigator.clipboard.writeText(text);
      $("#copyAllStatus").textContent = "فهرست مراحل و پرامپت شروع کپی شد.";
      toast("جعبه‌ابزار کپی شد.");
    } catch {
      $("#copyAllStatus").textContent = "مرورگر اجازه کپی نداد؛ متن پرامپت شروع را با دکمه کپی بردار.";
    }
  });

  // Active navigation based on the visible section.
  const navLinks = $$("#courseNav a");
  const observedSections = navLinks.map(link => document.querySelector(link.getAttribute("href"))).filter(Boolean);
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          navLinks.forEach(link => link.classList.toggle("active", link.getAttribute("href") === "#" + entry.target.id));
        }
      });
    }, { rootMargin: "-18% 0px -68% 0px" });
    observedSections.forEach(section => observer.observe(section));
  }
})();