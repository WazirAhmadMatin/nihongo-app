# %% [markdown]
# # Who stays? Retention and churn in a Japanese-learning Telegram app
#
# **Question.** Where do new learners drop off between `/start` and their first month, and what
# do the learners who stay do in their first two days that the others don't?
#
# **Data.** The owner's `/export` file from the bot: one pseudonymous row per user (a salted hash,
# no names or Telegram ids), the calendar days (Tokyo time) they were active, the features they used
# on day 0–1, and per-word answer counts. Run with `--demo` to use a simulated dataset instead.
#
# **Run.**
# ```
# pip install -r analysis/requirements.txt
# python analysis/retention_analysis.py analysis/data/nihongo_export_2026-12-15.json   # real export
# python analysis/retention_analysis.py --demo                                         # simulated
# ```
# It writes the charts and `report.md` to `analysis/out/` (ignored by git: never commit real data).
# Open this file in VS Code or Jupyter (jupytext) to run it cell by cell.
#
# The numbers come from `backend/retention.py`, the same code the in-app dashboard uses, so the
# notebook and the dashboard can't disagree. Definitions are at the top of that file.

# %%
import json
import os
import sys

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "backend"))
sys.path.insert(0, HERE)
import retention                       # noqa: E402  (pure analysis, opens no database)

args = [a for a in sys.argv[1:] if not a.startswith("-")] if "ipykernel" not in sys.modules else []
DEMO = "--demo" in sys.argv or not args
if DEMO:
    import synthetic
    data = synthetic.make()
else:
    with open(args[0], encoding="utf-8") as f:
        data = json.load(f)
OUT = os.path.join(HERE, "out")
os.makedirs(OUT, exist_ok=True)
SIM = "SIMULATED DATA · " if data.get("synthetic") else ""
res = retention.analyze(data)
print(f"{SIM}{res['users']} users, data up to {res['today']}, redesign on {res['redesign']}")

INK, HINT, GRID = "#16202a", "#64717d", "#e0e7ea"
TEAL, CORAL = "#0b8679", "#d9474d"           # before / after the redesign
plt.rcParams.update({"axes.spines.top": False, "axes.spines.right": False, "axes.edgecolor": GRID,
                     "axes.labelcolor": INK, "xtick.color": HINT, "ytick.color": HINT, "font.size": 10,
                     "axes.titleweight": "bold", "axes.titlesize": 12, "figure.dpi": 110})


def save(fig, name):
    fig.text(0.01, 0.01, f"{SIM}n={res['users']} users · data to {res['today']}", color=HINT, fontsize=8)
    fig.tight_layout(rect=(0, 0.03, 1, 1))
    fig.savefig(os.path.join(OUT, name), dpi=160)
    plt.close(fig)


# %% [markdown]
# ## 1. Users as a table
# Each row is a learner. `active` is the list of days since `/start` they came back on.

# %%
users = pd.DataFrame(data["users"])
users["join"] = pd.to_datetime(users["join"])
users["after_redesign"] = users["join"] >= pd.Timestamp(res["redesign"])
users["active_days"] = users["active"].map(len)
print(users[["join", "channel", "opened", "lesson", "active_days", "after_redesign"]].describe(include="all").T)

# %% [markdown]
# ## 2. The funnel
# Each day-N step only counts users who joined at least N days ago, so recent sign-ups don't drag
# the rates down. The bars are shares of the users eligible for that step.

# %%
fun = pd.DataFrame(res["funnel"]["all"])
print(fun[["step", "users", "of", "rate"]].to_string(index=False))
fig, ax = plt.subplots(figsize=(7, 3.6))
ax.barh(fun["step"][::-1], fun["rate"].fillna(0)[::-1] * 100, color=TEAL, height=0.6)
for y, (r, k, n) in enumerate(zip(fun["rate"][::-1], fun["users"][::-1], fun["of"][::-1])):
    ax.text((r or 0) * 100 + 1, y, f"{(r or 0):.0%}  ({k}/{n})", va="center", color=INK, fontsize=9)
ax.set_xlim(0, 115)
ax.set_xlabel("% of eligible users")
ax.set_title("From /start to day 30")
ax.xaxis.grid(True, color=GRID)
ax.set_axisbelow(True)
save(fig, "1_funnel.png")

# %% [markdown]
# ### Before vs. after the redesign
# The new look and first-run flow (goal, first word, plan) went live on the redesign day. Users who
# joined after it haven't had time to reach day 7 yet, so for now only the early steps compare.

# %%
cmp = pd.DataFrame({"step": [s["step"] for s in res["funnel"]["before"]],
                    "before": [s["rate"] for s in res["funnel"]["before"]],
                    "n_before": [s["of"] for s in res["funnel"]["before"]],
                    "after": [s["rate"] for s in res["funnel"]["after"]],
                    "n_after": [s["of"] for s in res["funnel"]["after"]]})
print(cmp.to_string(index=False))

# %% [markdown]
# ## 3. Weekly cohorts
# Share of each week's new users who were active in week 0, 1, 2 … after joining.

# %%
co = res["cohorts"]
width = max((len(c["weeks"]) for c in co), default=1)
grid = pd.DataFrame([[w["rate"] for w in c["weeks"]] + [None] * (width - len(c["weeks"])) for c in co],
                    index=[f"{c['week']} (n={c['size']})" for c in co], columns=[f"wk {i}" for i in range(width)])
print(grid.map(lambda v: "" if pd.isna(v) else f"{v:.0%}").to_string())
fig, ax = plt.subplots(figsize=(7, 0.45 * len(grid) + 1.4))
im = ax.imshow(grid.astype(float).values, cmap="BuGn", vmin=0, vmax=1, aspect="auto")
ax.set_yticks(range(len(grid)), grid.index)
ax.set_xticks(range(width), grid.columns)
for (i, j), v in pd.DataFrame(grid.values).stack().items():
    if pd.notna(v):
        ax.text(j, i, f"{v:.0%}", ha="center", va="center", fontsize=8, color="white" if v > 0.55 else INK)
ax.set_title("Weekly cohorts: share active each week after joining")
ax.spines[:].set_visible(False)
save(fig, "2_cohorts.png")

# %% [markdown]
# ## 4. Survival: how long do learners stay?
# Kaplan–Meier estimate over learners (users who did a first lesson). A learner has *churned* once they've been quiet for 7 days; anyone active
# more recently is still "at risk" and is censored at their current age, which is what makes this
# fairer than a plain average when many users are new. The log-rank test compares the two groups.

# %%
sv = res["survival"]
fig, ax = plt.subplots(figsize=(7, 3.8))
for key, color, label in (("before", TEAL, "Joined before redesign"), ("after", CORAL, "Joined after redesign")):
    pts = sv[key]
    if len(pts) > 1 or sv["n"][key]:
        ax.step([p["day"] for p in pts], [p["s"] * 100 for p in pts], where="post", color=color, lw=2,
                label=f"{label} (n={sv['n'][key]})")
ax.set_ylim(0, 102)
ax.set_xlabel("days since /start")
ax.set_ylabel("% still learning")
ax.yaxis.grid(True, color=GRID)
ax.legend(frameon=False)
p = sv["logrank_p"]
ax.set_title(f"Survival curve · median stay {sv['median_days']} days"
             + (f" · log-rank p={p:.3f}" if p is not None else ""))
save(fig, "3_survival.png")
print("median days:", sv["median_days"], "| churned:", sv["churned"], "| log-rank p:", p)

# %% [markdown]
# ## 5. What do the learners who stay do first?
# For learners who did a first lesson and joined at least 7 days ago: the day-7 return rate with
# and without each day-0/1 behaviour, with 95% Wilson intervals. **This is correlation, not cause**:
# motivated learners do more of everything. An A/B test is the way to prove cause.

# %%
ft = pd.DataFrame([{"feature": f["label"], "n_with": f["with"]["users"], "with_rate": f["with"]["rate"],
                    "n_without": f["without"]["users"], "without_rate": f["without"]["rate"],
                    "lift_pts": None if f["lift"] is None else round(100 * f["lift"], 1), "p": f["p"],
                    "lo": f["with"]["ci"][0], "hi": f["with"]["ci"][1]} for f in res["features"]])
print(ft.drop(columns=["lo", "hi"]).to_string(index=False))
show = ft[(ft["n_with"] >= 5) & (ft["n_without"] >= 5)]
fig, ax = plt.subplots(figsize=(7, 0.5 * max(len(show), 1) + 1.4))
for y, r in enumerate(show[::-1].itertuples()):
    ax.plot([r.without_rate * 100, r.with_rate * 100], [y, y], color=GRID, lw=3, zorder=1)
    ax.scatter(r.without_rate * 100, y, color=HINT, s=40, zorder=2, label="without" if y == 0 else None)
    ax.errorbar(r.with_rate * 100, y, xerr=[[100 * (r.with_rate - r.lo)], [100 * (r.hi - r.with_rate)]], fmt="o",
                color=TEAL, ms=7, capsize=3, zorder=3, label="with (95% CI)" if y == 0 else None)
ax.set_yticks(range(len(show)), show["feature"][::-1])
ax.set_xlim(0, 100)
ax.set_xlabel("% back on day 7 or later")
ax.set_title("Day-0/1 behaviour vs. coming back after a week")
ax.xaxis.grid(True, color=GRID)
ax.legend(frameon=False, loc="lower right")
save(fig, "4_features.png")

# %% [markdown]
# ### Adjusted for each other
# A logistic regression puts all behaviours in one model, so e.g. "reviewed cards" is compared
# between learners who were otherwise alike. Needs statsmodels and enough users; skipped otherwise.

# %%
model_text = "skipped (not enough users, or statsmodels missing)"
try:
    import numpy as np
    import statsmodels.api as sm
    elig = users[(users["lesson"]) & (users["join"] <= pd.Timestamp(res["today"]) - pd.Timedelta(days=7))].copy()
    elig["back_d7"] = elig["active"].map(lambda a: any(x >= 7 for x in a)).astype(int)
    keys = [f["key"] for f in res["features"] if f["with"]["users"] >= 10 and f["without"]["users"] >= 10]
    for k in keys:
        elig[k] = elig["first"].map(lambda fs, k=k: int(k in fs))
    if len(elig) >= 40 and keys and elig["back_d7"].nunique() == 2:
        fit = sm.Logit(elig["back_d7"], sm.add_constant(elig[keys].astype(float))).fit(disp=0)
        tab = pd.DataFrame({"odds_ratio": np.exp(fit.params), "p": fit.pvalues}).drop(index="const").round(3)
        model_text = tab.sort_values("odds_ratio", ascending=False).to_string()
except ImportError:
    pass
print(model_text)

# %% [markdown]
# ## 6. Daily use and the hardest words
# Hardest words are ranked by a shrunk miss rate, (misses + 5·average) / (tries + 5), so a word missed
# once out of once doesn't outrank one missed 60 times out of 100.

# %%
us = pd.DataFrame(res["usage"])
fig, ax = plt.subplots(figsize=(7, 3))
ax.bar(pd.to_datetime(us["day"]), us["active"], color=TEAL, width=0.7, label="active users")
ax.plot(pd.to_datetime(us["day"]), us["new"], color=CORAL, lw=2, label="new users")
ax.axvline(pd.Timestamp(res["redesign"]), color=HINT, ls="--", lw=1)
ax.text(pd.Timestamp(res["redesign"]), ax.get_ylim()[1] * 0.95, " redesign", color=HINT, fontsize=8, va="top")
ax.set_title("Daily active and new users (30 days)")
ax.legend(frameon=False, loc="lower left", bbox_to_anchor=(0, 1.08), ncol=2, fontsize=8)
ax.yaxis.grid(True, color=GRID)
fig.autofmt_xdate()
save(fig, "5_usage.png")
hard = pd.DataFrame(res["hardest"])
print(hard[["kanji", "reading", "english", "level", "tries", "miss_rate"]].to_string(index=False) if len(hard) else "no words yet")

# %% [markdown]
# ## 7. Report

# %%
def pct(v):
    return "–" if v is None else f"{v:.0%}"


f = {s["step"]: s for s in res["funnel"]["all"]}
biggest = max(zip(res["funnel"]["all"], res["funnel"]["all"][1:]),
              key=lambda ab: (ab[0]["rate"] or 0) - (ab[1]["rate"] or 0))
top = [x for x in res["features"] if x["lift"] is not None and x["with"]["users"] >= 5 and x["without"]["users"] >= 5]
lines = [f"# Retention report{' (SIMULATED DATA)' if SIM else ''}", "",
         f"{res['users']} users, data up to {res['today']}. Redesign went live {res['redesign']}.", "",
         "## Funnel", "", "| step | users | rate |", "|---|---|---|"]
lines += [f"| {s['step']} | {s['users']}/{s['of']} | {pct(s['rate'])} |" for s in res["funnel"]["all"]]
lines += ["", f"Biggest drop: **{biggest[0]['step']} → {biggest[1]['step']}** "
          f"({pct(biggest[0]['rate'])} → {pct(biggest[1]['rate'])}).", "",
          "## Survival", "", f"Median stay: {sv['median_days']} days (churn = {sv['churn_days']} quiet days). "
          f"Log-rank p before vs after redesign: {'–' if p is None else f'{p:.3f}'}.", "",
          "## First-days behaviour and day-7 return (correlation, not cause)", "",
          "| behaviour | with | without | lift | p |", "|---|---|---|---|---|"]
lines += [f"| {x['label']} | {pct(x['with']['rate'])} (n={x['with']['users']}) | {pct(x['without']['rate'])} "
          f"(n={x['without']['users']}) | {100 * x['lift']:+.0f} pts | {'–' if x['p'] is None else round(x['p'], 3)} |"
          for x in top]
lines += ["", "## Logistic regression (odds ratios)", "", "```", model_text, "```", "",
          "Charts: 1_funnel.png, 2_cohorts.png, 3_survival.png, 4_features.png, 5_usage.png"]
with open(os.path.join(OUT, "report.md"), "w", encoding="utf-8") as fh:
    fh.write("\n".join(lines) + "\n")
print("\n".join(lines))
