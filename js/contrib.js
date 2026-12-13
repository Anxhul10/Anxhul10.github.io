/*
 * Merged-contribution matrix: one cell = one merged PR/MR, grouped by project.
 * Cells link to the real PR. Hover/focus updates the readout line.
 * When the block scrolls into view the cells drop into place (CSS, driven by --i).
 */
(() => {
  const host = document.getElementById("contrib");
  if (!host) return;

  const GH = (repo, n) => `https://github.com/${repo}/pull/${n}`;
  const DATA = [
    {
      org: "Kubernetes SIGs", repo: "kueue", color: "var(--c1)",
      items: [
        [GH("kubernetes-sigs/kueue", 20491), "#20491", "Use cmp.Diff at TestQuotaReservedWaitTime"],
        [GH("kubernetes-sigs/kueue", 20455), "#20455", "Use cmp assertions in place of reflect assertions"],
        [GH("kubernetes-sigs/kueue", 20453), "#20453", "Add a BeForbiddenErrorWithMessage webhook matcher test"],
        [GH("kubernetes-sigs/kueue", 20400), "#20400", "Automated release-0.20 cherry-pick of #20226 (backport)"],
        [GH("kubernetes-sigs/kueue", 20395), "#20395", "Restrict permissions in krew-release.yml, disable persisted checkout credentials"],
        [GH("kubernetes-sigs/kueue", 20297), "#20297", "Enable Dependabot updates in .github/actions"],
        [GH("kubernetes-sigs/kueue", 20264), "#20264", "Use cmp.Diff for wait-for-pods-ready assertions on release-0.20"],
        [GH("kubernetes-sigs/kueue", 20233), "#20233", "Use cmp.Diff for wait-for-pods-ready assertions"],
        [GH("kubernetes-sigs/kueue", 20226), "#20226", "Use a map for test cases in the TAS flavor snapshot benchmark test"],
        [GH("kubernetes-sigs/kueue", 20050), "#20050", "Fix sequential execution of release commands"],
      ],
    },
    {
      org: "FOSSASIA", repo: "voxbento · eventyay", color: "var(--c2)",
      items: [
        [GH("fossasia/voxbento", 1330), "voxbento #1330", "Enforce non-empty channel sessions"],
        [GH("fossasia/voxbento", 976), "voxbento #976", "Include traceback while saving transcript"],
        [GH("fossasia/voxbento", 799), "voxbento #799", "Remove redundant declarations"],
        [GH("fossasia/voxbento", 726), "voxbento #726", "Add audio scheduler and TTS parser tests"],
        [GH("fossasia/voxbento", 720), "voxbento #720", "Remove dead code"],
        [GH("fossasia/eventyay", 7518), "eventyay #7518", "Import Team from organizer instead of team"],
      ],
    },
    {
      org: "Rocket.Chat", repo: "Rocket.Chat · fuselage", color: "var(--c5)",
      items: [
        [GH("RocketChat/Rocket.Chat", 35277), "Rocket.Chat #35277", "UI validation for existing email during user registration"],
        [GH("RocketChat/Rocket.Chat", 35357), "Rocket.Chat #35357", "Display password content toggle in account security page"],
        [GH("RocketChat/fuselage", 1743), "fuselage #1743", "Fix rendered-more-hooks issue on canvas"],
      ],
    },
    {
      org: "VideoLAN", repo: "vlc", color: "var(--c4)",
      items: [
        ["https://code.videolan.org/videolan/vlc/-/merge_requests/9060", "!9060", "Remove the deprecated Apple Trailers entry from Discover"],
        ["https://code.videolan.org/videolan/vlc/-/merge_requests/8778", "!8778", "Change the clear-button size to prevent UI overlap"],
      ],
    },
    {
      org: "GeekComputers", repo: "Python", color: "var(--c3)",
      items: [
        [GH("geekcomputers/Python", 2251), "#2251", "Add Python file for add_two_number"],
        [GH("geekcomputers/Python", 2248), "#2248", "Convert wind direction to degrees"],
      ],
    },
    {
      org: "Hiero", repo: "solo", color: "var(--c6)",
      items: [[GH("hiero-ledger/solo", 4072), "#4072", "Fix links to Solo User Guide and deployment docs"]],
    },
  ];

  const total = DATA.reduce((n, g) => n + g.items.length, 0);
  const DEFAULT = "Hover or focus a cell to see the pull request · select it to open it";

  let i = 0;
  const rows = DATA.map((g) => {
    const cells = g.items
      .map(([url, id, title]) => {
        const idx = i++;
        return `<a class="cell" href="${url}" target="_blank" rel="noopener" style="--i:${idx}"
          data-label="${g.org} ${id} — ${title}" aria-label="${g.org} ${id}: ${title} (merged)"></a>`;
      })
      .join("");
    return `<div class="contrib-row" style="--c:${g.color}">
      <span class="contrib-org">${g.org}<small>${g.repo}</small></span>
      <span class="contrib-cells">${cells}</span>
      <span class="contrib-n">${g.items.length}</span>
    </div>`;
  }).join("");

  host.innerHTML = `
    <div class="contrib-head">
      <span class="contrib-total"><strong>${total}</strong> merged PRs &amp; MRs</span>
      <span class="contrib-key"><i aria-hidden="true"></i> one square = one merged contribution</span>
    </div>
    <div class="contrib-grid">${rows}</div>
    <p class="contrib-readout" aria-live="polite">${DEFAULT}</p>`;

  const readout = host.querySelector(".contrib-readout");
  const show = (e) => {
    const c = e.target.closest(".cell");
    readout.textContent = c ? c.dataset.label : DEFAULT;
    readout.classList.toggle("on", !!c);
  };
  host.addEventListener("pointerover", show);
  host.addEventListener("focusin", show);
  host.addEventListener("pointerleave", () => {
    readout.textContent = DEFAULT;
    readout.classList.remove("on");
  });
})();
