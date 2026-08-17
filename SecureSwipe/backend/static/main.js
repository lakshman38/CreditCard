document.addEventListener("DOMContentLoaded", () => {
    // Smooth page entry transition.
    requestAnimationFrame(() => {
        document.body.classList.add("page-ready");
    });

    initSmoothScroll();
    initNavState();
    initButtonAnimations();
    initFloatingBadges();
    initBackgroundParticles();
    initUploadButtonEffect();
    initUploadPageInteractions();
    initCreateAccountValidation();
    initLoginRedirect();
    initManualEntryForm();
    initResultPage();
    initHistoryPage();
    initShapPage();
    initSettingsPage();
    initSupportPage();
});

function initSmoothScroll() {
    const anchorLinks = document.querySelectorAll('a[href^="#"]');
    anchorLinks.forEach((link) => {
        link.addEventListener("click", (event) => {
            const href = link.getAttribute("href");
            if (!href || href === "#") {
                event.preventDefault();
                return;
            }

            const target = document.querySelector(href);
            if (!target) {
                return;
            }

            event.preventDefault();
            target.scrollIntoView({ behavior: "smooth", block: "start" });
        });
    });
}

function initNavState() {
    const navItems = document.querySelectorAll(".nav-item");
    if (!navItems.length) {
        return;
    }

    const currentPage = window.location.pathname.split("/").pop() || "index.html";

    navItems.forEach((item) => {
        const href = item.getAttribute("href");
        if (href && href === currentPage) {
            item.classList.add("active");
        }

        item.addEventListener("click", (event) => {
            const targetHref = item.getAttribute("href");
            const shouldNavigate = targetHref && targetHref !== "#";

            navItems.forEach((navItem) => navItem.classList.remove("active"));
            item.classList.add("active");

            if (!shouldNavigate) {
                event.preventDefault();
            }
        });
    });
}

function initButtonAnimations() {
    const interactiveItems = document.querySelectorAll(".btn, .benefit-card, .nav-item");
    interactiveItems.forEach((item) => {
        item.addEventListener("pointermove", (event) => {
            const rect = item.getBoundingClientRect();
            const x = ((event.clientX - rect.left) / rect.width) * 100;
            const y = ((event.clientY - rect.top) / rect.height) * 100;
            item.style.setProperty("--mx", `${x}%`);
            item.style.setProperty("--my", `${y}%`);
        });

        item.addEventListener("mouseenter", () => {
            item.style.willChange = "transform";
        });

        item.addEventListener("mouseleave", () => {
            item.style.removeProperty("--mx");
            item.style.removeProperty("--my");
            item.style.willChange = "auto";
        });
    });
}

function initFloatingBadges() {
    const badges = document.querySelectorAll(".floating-badge");
    const heroVisual = document.querySelector(".hero-visual");

    if (!badges.length || !heroVisual) {
        return;
    }

    const baseOffsets = [];
    badges.forEach((badge, index) => {
        baseOffsets[index] = {
            x: (Math.random() - 0.5) * 8,
            y: (Math.random() - 0.5) * 8,
            phase: Math.random() * Math.PI * 2
        };
    });

    let pointerX = 0;
    let pointerY = 0;

    heroVisual.addEventListener("pointermove", (event) => {
        const rect = heroVisual.getBoundingClientRect();
        pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 1.2;
        pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 1.2;
    });

    heroVisual.addEventListener("pointerleave", () => {
        pointerX = 0;
        pointerY = 0;
    });

    const animateBadges = (time) => {
        badges.forEach((badge, index) => {
            const offset = baseOffsets[index];
            const t = time * 0.0015 + offset.phase;
            const driftX = Math.sin(t) * 4 + offset.x;
            const driftY = Math.cos(t * 0.9) * 5 + offset.y;
            const parallaxX = pointerX * (index + 1) * 2.1;
            const parallaxY = pointerY * (index + 1) * 2.3;
            badge.style.transform = `translate(${driftX + parallaxX}px, ${driftY + parallaxY}px)`;
        });

        requestAnimationFrame(animateBadges);
    };

    requestAnimationFrame(animateBadges);
}

function initBackgroundParticles() {
    const confettiLayer = document.querySelector(".bg-confetti");
    if (!confettiLayer) {
        return;
    }

    const canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    confettiLayer.appendChild(canvas);

    const context = canvas.getContext("2d");
    if (!context) {
        return;
    }

    const particles = [];
    const colors = ["#00f0ff", "#00bcd4", "#ff9a34", "#ff6b2f", "#98e9ff"];

    const getParticleCount = () => {
        const area = window.innerWidth * window.innerHeight;
        return Math.max(34, Math.min(96, Math.floor(area / 30000)));
    };

    const resizeCanvas = () => {
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(window.innerWidth * ratio);
        canvas.height = Math.floor(window.innerHeight * ratio);
        canvas.style.width = `${window.innerWidth}px`;
        canvas.style.height = `${window.innerHeight}px`;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };

    const createParticle = () => ({
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        size: 1.2 + Math.random() * 2.2,
        velocityX: (Math.random() - 0.5) * 0.4,
        velocityY: 0.15 + Math.random() * 0.55,
        alpha: 0.2 + Math.random() * 0.55,
        color: colors[Math.floor(Math.random() * colors.length)]
    });

    const rebuildParticles = () => {
        const count = getParticleCount();
        particles.length = 0;
        for (let i = 0; i < count; i += 1) {
            particles.push(createParticle());
        }
    };

    const drawParticles = () => {
        context.clearRect(0, 0, window.innerWidth, window.innerHeight);

        particles.forEach((particle) => {
            particle.x += particle.velocityX;
            particle.y += particle.velocityY;

            if (particle.y > window.innerHeight + 10) {
                particle.y = -10;
                particle.x = Math.random() * window.innerWidth;
            }

            if (particle.x < -10) {
                particle.x = window.innerWidth + 10;
            }

            if (particle.x > window.innerWidth + 10) {
                particle.x = -10;
            }

            context.beginPath();
            context.globalAlpha = particle.alpha;
            context.fillStyle = particle.color;
            context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
            context.fill();
        });

        context.globalAlpha = 1;
        requestAnimationFrame(drawParticles);
    };

    resizeCanvas();
    rebuildParticles();
    drawParticles();

    window.addEventListener("resize", () => {
        resizeCanvas();
        rebuildParticles();
    });
}

function initUploadButtonEffect() {
    const uploadButton = document.getElementById("upload-file-btn");
    if (!uploadButton) {
        return;
    }

    uploadButton.addEventListener("click", (event) => {
        const rect = uploadButton.getBoundingClientRect();
        const ripple = document.createElement("span");
        const diameter = Math.max(rect.width, rect.height);

        ripple.style.position = "absolute";
        ripple.style.pointerEvents = "none";
        ripple.style.width = `${diameter}px`;
        ripple.style.height = `${diameter}px`;
        ripple.style.left = `${event.clientX - rect.left - diameter / 2}px`;
        ripple.style.top = `${event.clientY - rect.top - diameter / 2}px`;
        ripple.style.borderRadius = "50%";
        ripple.style.background = "rgba(255,255,255,0.4)";
        ripple.style.transform = "scale(0)";
        ripple.style.transition = "transform 450ms ease, opacity 450ms ease";

        uploadButton.appendChild(ripple);

        requestAnimationFrame(() => {
            ripple.style.transform = "scale(2.2)";
            ripple.style.opacity = "0";
        });

        window.setTimeout(async () => {
            ripple.remove();
            try {
                const statusResponse = await fetch("/api/auth/status");
                const statusData = await statusResponse.json();
                window.location.href = statusData.logged_in ? "/upload" : "/login";
            } catch (_err) {
                window.location.href = "/login";
            }
        }, 220);
    });
}

function initUploadPageInteractions() {
    const fileInput = document.getElementById("transaction-file");
    const dropZone = document.getElementById("drop-zone");
    const fileStatus = document.getElementById("selected-file-name");
    const startButton = document.getElementById("start-analysis-btn");
    const allowed = ["csv", "xlsx", "json", "pdf"];

    if (!fileInput && !dropZone && !startButton) {
        return;
    }

    const isAllowed = (file) => {
        if (!file || !file.name) {
            return false;
        }
        const extension = file.name.split(".").pop().toLowerCase();
        return allowed.includes(extension);
    };

    const setStatus = (text) => {
        if (fileStatus) {
            fileStatus.textContent = text;
        }
    };

    const applySelectedFile = (file) => {
        if (!isAllowed(file)) {
            setStatus("Invalid format. Only CSV, XLSX, JSON, and PDF are allowed.");
            if (fileInput) {
                fileInput.value = "";
            }
            return false;
        }

        setStatus(`Selected file: ${file.name}`);
        return true;
    };

    if (fileInput) {
        fileInput.addEventListener("change", (event) => {
            const selected = event.target.files && event.target.files[0];
            if (selected) {
                applySelectedFile(selected);
            }
        });
    }

    if (dropZone && fileInput) {
        dropZone.addEventListener("click", () => fileInput.click());
        dropZone.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                fileInput.click();
            }
        });

        ["dragenter", "dragover"].forEach((eventName) => {
            dropZone.addEventListener(eventName, (event) => {
                event.preventDefault();
                dropZone.classList.add("drag-over");
            });
        });

        ["dragleave", "drop"].forEach((eventName) => {
            dropZone.addEventListener(eventName, (event) => {
                event.preventDefault();
                dropZone.classList.remove("drag-over");
            });
        });

        dropZone.addEventListener("drop", (event) => {
            const dropped = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
            if (!dropped) {
                return;
            }

            if (!applySelectedFile(dropped)) {
                return;
            }

            const dataTransfer = new DataTransfer();
            dataTransfer.items.add(dropped);
            fileInput.files = dataTransfer.files;
        });
    }

    if (startButton) {
        startButton.addEventListener("click", async () => {
            const selectedFile = fileInput && fileInput.files && fileInput.files[0];

            if (!selectedFile || !isAllowed(selectedFile)) {
                setStatus("Please upload a valid CSV, XLSX, JSON, or PDF file first.");
                return;
            }

            if (selectedFile.size > 5 * 1024 * 1024) {
                setStatus("File too large. Maximum allowed size is 5MB.");
                return;
            }

            setStatus("Analyzing\u2026 please wait.");
            startButton.disabled = true;
            startButton.textContent = "Analyzing\u2026";

            const formData = new FormData();
            formData.append("file", selectedFile);

            try {
                const response = await fetch("/api/upload", { method: "POST", body: formData });
                const data = await response.json();

                if (!response.ok) {
                    setStatus(`Upload failed: ${data.error || "Analysis failed"}`);
                    startButton.disabled = false;
                    startButton.textContent = "Start Analysis";
                    return;
                }

                sessionStorage.setItem("prediction_result", JSON.stringify({
                    type: "upload",
                    filename: selectedFile.name,
                    data,
                }));
                window.location.href = "/processing";
            } catch (err) {
                setStatus(`Network error: ${err.message}`);
                startButton.disabled = false;
                startButton.textContent = "Start Analysis";
            }
        });
    }
}

function initCreateAccountValidation() {
    const createForm = document.getElementById("create-account-form");
    if (!createForm) {
        return;
    }

    const passwordInput = document.getElementById("create-password");
    const confirmInput = document.getElementById("confirm-password");
    const message = document.getElementById("create-account-message");
    const passwordRule = /^(?=.*[A-Z])(?=.*[^A-Za-z0-9]).{8,}$/;

    createForm.addEventListener("submit", async (event) => {
        const password = passwordInput ? passwordInput.value : "";
        const confirm = confirmInput ? confirmInput.value : "";

        if (!passwordRule.test(password)) {
            event.preventDefault();
            if (message) {
                message.textContent = "Password must be 8+ characters with at least 1 capital and 1 special character.";
                message.classList.remove("success");
                message.classList.add("error");
            }
            return;
        }

        if (password !== confirm) {
            event.preventDefault();
            if (message) {
                message.textContent = "Confirm password does not match.";
                message.classList.remove("success");
                message.classList.add("error");
            }
            return;
        }

        event.preventDefault();
        if (message) {
            message.textContent = "Account created successfully.";
            message.classList.remove("error");
            message.classList.add("success");
        }

        window.location.href = "/login";
    });
}

function initLoginRedirect() {
    const loginForm = document.getElementById("login-form");
    if (!loginForm) {
        return;
    }

    const loginMessage = document.getElementById("login-message");
    const submitBtn = loginForm.querySelector("button[type=submit]");

    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const email = document.getElementById("email")?.value || "";
        const password = document.getElementById("password")?.value || "";

        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = "Signing in...";
        }
        if (loginMessage) {
            loginMessage.textContent = "Authenticating...";
            loginMessage.className = "form-message";
        }

        try {
            const response = await fetch("/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, password }),
            });

            const data = await response.json();
            if (!response.ok) {
                if (loginMessage) {
                    loginMessage.textContent = data.error || "Login failed.";
                    loginMessage.className = "form-message error";
                }
                return;
            }

            if (loginMessage) {
                loginMessage.textContent = "Login successful. Redirecting...";
                loginMessage.className = "form-message success";
            }
            window.location.href = data.redirect || "/dashboard";
        } catch (_err) {
            if (loginMessage) {
                loginMessage.textContent = "Network error. Please try again.";
                loginMessage.className = "form-message error";
            }
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = "Login";
            }
        }
    });
}

// ═══════════════════════════════════════════════════════════════════════════
// Manual Entry page
// ═══════════════════════════════════════════════════════════════════════════

function initManualEntryForm() {
    const form = document.getElementById("manual-entry-form");
    if (!form) {
        return;
    }

    const banner = document.getElementById("prediction-banner");
    const labelEl = document.getElementById("prediction-label");
    const confEl = document.getElementById("prediction-confidence");

    const showBanner = (result) => {
        if (!banner) {
            return;
        }
        banner.style.display = "block";
        const isFraud = result.is_fraud || result.prediction === "FRAUD";
        labelEl.textContent = isFraud ? "\u26a0 FRAUD DETECTED" : "\u2713 TRANSACTION LEGITIMATE";
        confEl.textContent = `Confidence: ${result.confidence}%`;
        banner.classList.toggle("fraud-banner", isFraud);
    };

    const FIELDS = ["Time", ...Array.from({ length: 28 }, (_, i) => `V${i + 1}`), "Amount"];

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        const submitBtn = form.querySelector("button[type=submit]");
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = "Analyzing\u2026";
        }

        const data = {};
        FIELDS.forEach((name) => {
            const input = form.querySelector(`[name="${name}"]`);
            data[name] = parseFloat(input?.value) || 0;
        });

        try {
            const response = await fetch("/api/predict", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data),
            });
            const result = await response.json();

            if (!response.ok) {
                if (banner) {
                    banner.style.display = "block";
                    labelEl.textContent = `Error: ${result.error || "Request failed"}`;
                    confEl.textContent = "";
                    banner.classList.remove("fraud-banner");
                }
                return;
            }

            showBanner(result);

            // Also store for the result page.
            sessionStorage.setItem("prediction_result", JSON.stringify({ type: "manual", data: result }));
        } catch (err) {
            if (banner) {
                banner.style.display = "block";
                labelEl.textContent = `Network error: ${err.message}`;
                confEl.textContent = "";
                banner.classList.remove("fraud-banner");
            }
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i> Run Fraud Analysis';
            }
        }
    });
}

// ═══════════════════════════════════════════════════════════════════════════
// Result page  – reads sessionStorage written by upload or manual entry
// ═══════════════════════════════════════════════════════════════════════════

function initResultPage() {
    const resultPage = document.getElementById("result-page");
    if (!resultPage) {
        return;
    }

    const noResults = document.getElementById("no-results");
    const container = document.getElementById("results-container");
    const tbody = document.getElementById("results-tbody");

    const stored = sessionStorage.getItem("prediction_result");
    if (!stored) {
        if (noResults) noResults.style.display = "block";
        if (container) container.style.display = "none";
        return;
    }

    const parsed = JSON.parse(stored);
    if (noResults) noResults.style.display = "none";
    if (container) container.style.display = "block";

    let rows = [];

    if (parsed.type === "manual") {
        const r = parsed.data;
        rows = [{ amount: r.amount, time: r.time, prediction: r.prediction, confidence: r.confidence }];
        document.getElementById("total-count").textContent = "1";
        document.getElementById("fraud-count").textContent = r.is_fraud ? "1" : "0";
        document.getElementById("legit-count").textContent = r.is_fraud ? "0" : "1";
        document.getElementById("fraud-rate").textContent = r.is_fraud ? "100%" : "0%";
    } else if (parsed.type === "upload") {
        const d = parsed.data;
        rows = d.results || [];
        document.getElementById("total-count").textContent = d.total_transactions;
        document.getElementById("fraud-count").textContent = d.fraud_count;
        document.getElementById("legit-count").textContent = d.legitimate_count;
        document.getElementById("fraud-rate").textContent = `${d.fraud_rate}%`;
    }

    if (tbody) {
        tbody.innerHTML = rows.map((row, index) => {
            const isFraud = row.prediction === "FRAUD";
            return `
                <tr class="${isFraud ? "fraud-row" : ""}">
                    <td>${index + 1}</td>
                    <td>$${Number(row.amount).toFixed(2)}</td>
                    <td>${row.time}</td>
                    <td><span class="badge ${isFraud ? "badge-fraud" : "badge-safe"}">${row.prediction}</span></td>
                    <td>${row.confidence}%</td>
                </tr>`;
        }).join("");
    }
}

// ═══════════════════════════════════════════════════════════════════════════
// History page  – live-fetches from GET /api/history
// ═══════════════════════════════════════════════════════════════════════════

function initHistoryPage() {
    const historyPage = document.getElementById("history-page");
    if (!historyPage) {
        return;
    }

    let currentPage = 1;
    let totalPages = 1;
    let sourceFilter = "all";
    let predFilter = "all";

    const tbody = document.getElementById("history-tbody");
    const prevBtn = document.getElementById("prev-page");
    const nextBtn = document.getElementById("next-page");
    const pageInfo = document.getElementById("page-info");
    const totalEl = document.getElementById("h-total");
    const fraudEl = document.getElementById("h-fraud");
    const legitEl = document.getElementById("h-legit");

    const loadHistory = async () => {
        if (tbody) {
            tbody.innerHTML = `<tr><td colspan="8" class="loading-row">Loading\u2026</td></tr>`;
        }

        try {
            const response = await fetch(`/api/history?page=${currentPage}&limit=20`);
            const data = await response.json();

            if (!response.ok) {
                tbody.innerHTML = `<tr><td colspan="8" class="loading-row">Error: ${data.error}</td></tr>`;
                return;
            }

            totalPages = data.pages || 1;

            // Apply client-side filters to the page data.
            let transactions = data.transactions || [];
            if (sourceFilter !== "all") transactions = transactions.filter((t) => t.source === sourceFilter);
            if (predFilter !== "all") transactions = transactions.filter((t) => t.prediction === predFilter);

            // Update stats from unfiltered total.
            const allRows = data.transactions || [];
            if (totalEl) totalEl.textContent = data.total;
            if (fraudEl) fraudEl.textContent = allRows.filter((t) => t.prediction === "FRAUD").length;
            if (legitEl) legitEl.textContent = allRows.filter((t) => t.prediction === "LEGITIMATE").length;

            if (pageInfo) pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;
            if (prevBtn) prevBtn.disabled = currentPage <= 1;
            if (nextBtn) nextBtn.disabled = currentPage >= totalPages;

            if (!transactions.length) {
                tbody.innerHTML = `<tr><td colspan="8" class="loading-row">No transactions found.</td></tr>`;
                return;
            }

            tbody.innerHTML = transactions.map((t) => {
                const isFraud = t.prediction === "FRAUD";
                const date = new Date(t.date + "Z").toLocaleString();
                return `
                    <tr class="${isFraud ? "fraud-row" : ""}">
                        <td>${t.id}</td>
                        <td>${date}</td>
                        <td>$${Number(t.amount).toFixed(2)}</td>
                        <td>${t.time}</td>
                        <td><span class="badge ${isFraud ? "badge-fraud" : "badge-safe"}">${t.prediction}</span></td>
                        <td>${t.confidence}%</td>
                        <td>${t.source}</td>
                        <td><button class="delete-btn" data-id="${t.id}" title="Delete record"><i class="fa-solid fa-trash"></i></button></td>
                    </tr>`;
            }).join("");

            // Attach delete handlers.
            tbody.querySelectorAll(".delete-btn").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    const id = btn.getAttribute("data-id");
                    if (!window.confirm("Delete this transaction record?")) {
                        return;
                    }
                    const resp = await fetch(`/api/history/${id}`, { method: "DELETE" });
                    if (resp.ok) {
                        loadHistory();
                    }
                });
            });
        } catch (err) {
            if (tbody) {
                tbody.innerHTML = `<tr><td colspan="8" class="loading-row">Network error: ${err.message}</td></tr>`;
            }
        }
    };

    if (prevBtn) {
        prevBtn.addEventListener("click", () => {
            if (currentPage > 1) {
                currentPage -= 1;
                loadHistory();
            }
        });
    }

    if (nextBtn) {
        nextBtn.addEventListener("click", () => {
            if (currentPage < totalPages) {
                currentPage += 1;
                loadHistory();
            }
        });
    }

    document.getElementById("source-filter")?.addEventListener("change", (e) => {
        sourceFilter = e.target.value;
        currentPage = 1;
        loadHistory();
    });

    document.getElementById("prediction-filter")?.addEventListener("change", (e) => {
        predFilter = e.target.value;
        currentPage = 1;
        loadHistory();
    });

    document.getElementById("refresh-history")?.addEventListener("click", () => loadHistory());

    // Initial load.
    loadHistory();
}

// ═══════════════════════════════════════════════════════════════════════════
// SHAP page
// ═══════════════════════════════════════════════════════════════════════════

function initShapPage() {
    const shapPage = document.getElementById("shap-page");
    if (!shapPage) {
        return;
    }

    const form = document.getElementById("shap-form");
    const btn = document.getElementById("shap-generate-btn");
    const msg = document.getElementById("shap-message");
    const output = document.getElementById("shap-output");
    const predEl = document.getElementById("shap-prediction");
    const confEl = document.getElementById("shap-confidence");
    const textEl = document.getElementById("shap-explanation");
    const summaryImg = document.getElementById("shap-summary-img");
    const forceImg = document.getElementById("shap-force-img");
    const bodyEl = document.getElementById("shap-feature-body");

    const fields = ["Time", ...Array.from({ length: 28 }, (_, i) => `V${i + 1}`), "Amount"];

    form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!btn) {
            return;
        }

        const payload = {};
        fields.forEach((key) => {
            payload[key] = parseFloat(form.querySelector(`[name="${key}"]`)?.value) || 0;
        });

        btn.disabled = true;
        btn.textContent = "Generating...";
        if (msg) {
            msg.textContent = "Computing SHAP values and generating plots...";
            msg.className = "form-message";
        }

        try {
            const response = await fetch("/shap_values", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await response.json();

            if (!response.ok) {
                if (msg) {
                    msg.textContent = `Error: ${data.error || "Failed to generate SHAP output."}`;
                    msg.className = "form-message error";
                }
                if (output) {
                    output.style.display = "none";
                }
                return;
            }

            if (predEl) {
                predEl.textContent = data.prediction;
            }
            if (confEl) {
                confEl.textContent = `${data.confidence}%`;
            }
            if (textEl) {
                textEl.textContent = data.explanation || "Explanation generated successfully.";
            }
            if (summaryImg) {
                summaryImg.src = `${data.summary_plot}?t=${Date.now()}`;
            }
            if (forceImg) {
                if (data.force_plot) {
                    forceImg.src = `${data.force_plot}?t=${Date.now()}`;
                    forceImg.style.display = "block";
                } else {
                    forceImg.removeAttribute("src");
                    forceImg.style.display = "none";
                }
            }
            if (bodyEl) {
                bodyEl.innerHTML = (data.feature_importance || []).slice(0, 12).map((item) => `
                    <tr>
                        <td>${item.feature}</td>
                        <td>${item.feature_value}</td>
                        <td>${item.shap_value}</td>
                        <td>${item.abs_shap}</td>
                    </tr>
                `).join("");
            }

            if (output) {
                output.style.display = "grid";
            }
            if (msg) {
                msg.textContent = "SHAP explanation generated successfully.";
                msg.className = "form-message success";
            }
        } catch (err) {
            if (msg) {
                msg.textContent = `Network error: ${err.message}`;
                msg.className = "form-message error";
            }
        } finally {
            btn.disabled = false;
            btn.textContent = "Generate Explanation";
        }
    });
}

// ═══════════════════════════════════════════════════════════════════════════
// Settings page
// ═══════════════════════════════════════════════════════════════════════════

function initSettingsPage() {
    const page = document.getElementById("settings-page");
    if (!page) {
        return;
    }

    const themeEl = document.getElementById("theme-select");
    const alertsEl = document.getElementById("alerts-toggle");
    const thresholdEl = document.getElementById("fraud-threshold");
    const thresholdValEl = document.getElementById("threshold-value");
    const saveBtn = document.getElementById("save-settings-btn");
    const messageEl = document.getElementById("settings-message");

    const applyTheme = (theme) => {
        document.body.classList.toggle("theme-light", theme === "light");
    };

    const setMessage = (text, type = "") => {
        if (!messageEl) {
            return;
        }
        messageEl.textContent = text;
        messageEl.className = `form-message ${type}`.trim();
    };

    const loadSettings = async () => {
        try {
            const response = await fetch("/settings?format=json", {
                headers: { "X-Requested-With": "XMLHttpRequest" },
            });
            const data = await response.json();

            if (!response.ok) {
                setMessage(data.error || "Failed to load settings.", "error");
                return;
            }

            const s = data.settings;
            if (themeEl) {
                themeEl.value = s.theme;
            }
            if (alertsEl) {
                alertsEl.checked = !!s.alerts_enabled;
            }
            if (thresholdEl) {
                thresholdEl.value = Number(s.fraud_threshold).toFixed(2);
            }
            if (thresholdValEl) {
                thresholdValEl.textContent = Number(s.fraud_threshold).toFixed(2);
            }
            applyTheme(s.theme);
        } catch (err) {
            setMessage(`Network error: ${err.message}`, "error");
        }
    };

    thresholdEl?.addEventListener("input", () => {
        if (thresholdValEl) {
            thresholdValEl.textContent = Number(thresholdEl.value).toFixed(2);
        }
    });

    themeEl?.addEventListener("change", () => applyTheme(themeEl.value));

    saveBtn?.addEventListener("click", async () => {
        const payload = {
            theme: themeEl?.value || "dark",
            alerts_enabled: !!alertsEl?.checked,
            fraud_threshold: Number(thresholdEl?.value || 0.5),
        };

        saveBtn.disabled = true;
        saveBtn.textContent = "Saving...";
        setMessage("Saving preferences...");

        try {
            const response = await fetch("/settings/update", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await response.json();

            if (!response.ok) {
                setMessage(`Error: ${data.error || "Failed to save settings."}`, "error");
                return;
            }

            applyTheme(data.settings.theme);
            setMessage("Settings saved successfully.", "success");
        } catch (err) {
            setMessage(`Network error: ${err.message}`, "error");
        } finally {
            saveBtn.disabled = false;
            saveBtn.textContent = "Save Settings";
        }
    });

    loadSettings();
}

// ═══════════════════════════════════════════════════════════════════════════
// Support page
// ═══════════════════════════════════════════════════════════════════════════

function initSupportPage() {
    const page = document.getElementById("support-page");
    if (!page) {
        return;
    }

    const form = document.getElementById("support-form");
    const submitBtn = document.getElementById("support-submit-btn");
    const messageEl = document.getElementById("support-message-box");

    const setMessage = (text, type = "") => {
        if (!messageEl) {
            return;
        }
        messageEl.textContent = text;
        messageEl.className = `form-message ${type}`.trim();
    };

    form?.addEventListener("submit", async (event) => {
        event.preventDefault();

        const payload = {
            name: document.getElementById("support-name")?.value?.trim() || "",
            email: document.getElementById("support-email")?.value?.trim() || "",
            message: document.getElementById("support-message")?.value?.trim() || "",
        };

        submitBtn.disabled = true;
        submitBtn.textContent = "Submitting...";
        setMessage("Submitting your request...");

        try {
            const response = await fetch("/support", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            const data = await response.json();

            if (!response.ok) {
                setMessage(`Error: ${data.error || "Failed to submit support request."}`, "error");
                return;
            }

            form.reset();
            setMessage(`Request submitted successfully. Ticket #${data.request_id}`, "success");
        } catch (err) {
            setMessage(`Network error: ${err.message}`, "error");
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = "Submit Request";
        }
    });
}
