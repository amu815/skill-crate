# Contributing a Skill to `skill-crate`

Welcome! `skill-crate` is designed so contributing a new battle-tested engineering skill takes **under 5 minutes** and is verified automatically by our local linter and deterministic trigger evaluator.

## Add a New Skill in 4 Steps

```bash
# 1. Clone & install devDependencies (TypeScript + @types/node only)
git clone https://github.com/amu815/skill-crate.git
cd skill-crate
npm install && npm run build

# 2. Scaffold a brand-new skill with valid SKILL.md, meta.json, and eval.json
node dist/cli.js new your-skill-name

# 3. Edit registry/your-skill-name/{SKILL.md,meta.json,eval.json}
#    Keep it concise, concrete, and anti-slop!

# 4. Run full typecheck, unit tests, security lint, and cross-skill trigger eval
npm run typecheck && npm test && npm run validate-registry
```

## Quality Bar (Enforced by `skill-crate lint` & `eval`)

Every skill in `registry/<id>/` must satisfy:

1. **Valid YAML Frontmatter**: `name` (kebab-case matching folder ID) and concise `description` (`<= 300` chars / `<= 80` tokens) clearly stating *when* an agent should trigger the skill.
2. **Strict Token Budget**: Full `SKILL.md` body `<= 1,200` tokens (target `300–700` tokens). Zero filler prose or motivational fluff.
3. **Actionable Engineering Structure**: Concrete workflow steps, verification checklist or guardrails, and clear stop/failure conditions.
4. **Zero Security Hazards**: No stealth Unicode (`U+200B..U+200F`, BiDi overrides, Unicode Tags `U+E0000+`), no hidden HTML-comment directives, no prompt-injection phrasing, no `curl | bash`, no hardcoded secrets, and no workstation-specific paths.
5. **Trigger Specificity (`eval.json`)**: At least `4` realistic `shouldTrigger` prompts and `3` `shouldNotTrigger` prompts achieving high cross-skill precision & recall.

## Looking for Ideas?

Check our `good first issue` tickets for requested domain skills (Docker, Kubernetes, Rust, Go, GraphQL, Accessibility, Git rescue, OpenAPI, Terraform, etc.), or open a PR with your own daily engineering workflow!
