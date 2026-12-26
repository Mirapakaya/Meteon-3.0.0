import { Eye, FilePlus2, LayoutTemplate, MoreHorizontal, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import {
  BUILTIN_TEMPLATES,
  TEMPLATE_CATEGORIES,
} from "../../core/builtinTemplates";
import type { BuiltinTemplate, TemplateCategory } from "../../core/builtinTemplates";
import { displayTitle } from "../../core/model";
import { foldText } from "../../core/search";
import { tagClass } from "../../core/tags";
import { findTemplatesPage, listTemplates } from "../../core/templates";
import { t } from "../i18n";
import { createFromTemplate, createPage, createTemplatesPageQuietly } from "../operations";
import { openPage } from "../router";
import { useTagColors } from "../tagColors";
import { setUi, toast } from "../ui";
import { run, useWorkspace } from "../workspace";
import { Menu } from "./Menu";
import { pageMenuEntries } from "./pageMenu";
import { Dialog, relativeTime, useShowMore } from "./primitives";
import { PageIcon } from "./Sidebar";
import { TopBar } from "./TopBar";

function createFromBuiltin(
  state: ReturnType<typeof useWorkspace>,
  tpl: BuiltinTemplate,
  saveAsUserTemplate: boolean,
): boolean {
  const parentId = saveAsUserTemplate
    ? (findTemplatesPage(state)?.id ?? createTemplatesPageQuietly())
    : null;
  if (saveAsUserTemplate && !parentId) return false;
  const id = createPage({ parentId, title: tpl.title });
  if (!id) return false;
  const now = Date.now();
  run({ type: "page.setIcon", id, icon: tpl.icon, now });
  run({ type: "page.setDoc", id, doc: tpl.buildDoc(), now });
  if (saveAsUserTemplate) toast(`Saved "${tpl.title}" to your templates.`);
  return true;
}

export function TemplatesView() {
  const state = useWorkspace();
  useTagColors();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<TemplateCategory | "All">("All");
  const [preview, setPreview] = useState<BuiltinTemplate | null>(null);
  const templates = useMemo(() => listTemplates(state), [state]);
  const [menu, setMenu] = useState<{ id: string; anchor: HTMLElement | DOMRect } | null>(null);

  const matching = useMemo(() => {
    const words = foldText(query).split(/\s+/).filter(Boolean);
    if (!words.length) return templates;
    return templates.filter((page) => {
      const title = foldText(displayTitle(page));
      const tags = page.tags.map((tag) => foldText(tag));
      return words.every((word) =>
        word.startsWith("#")
          ? tags.some((tag) => tag.startsWith(word.slice(1)))
          : title.includes(word) || tags.some((tag) => tag.startsWith(word)),
      );
    });
  }, [templates, query]);

  const matchingBuiltins = useMemo(() => {
    const words = foldText(query).split(/\s+/).filter(Boolean);
    return BUILTIN_TEMPLATES.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (!words.length) return true;
      const hay = foldText(`${item.title} ${item.description} ${item.category} ${item.tags.join(" ")}`);
      return words.every((word) => hay.includes(word.replace(/^#/, "")));
    });
  }, [query, category]);

  const listed = useShowMore(matching, 60);

  const newTemplate = () => {
    const container = findTemplatesPage(state)?.id ?? createTemplatesPageQuietly();
    if (container) createPage({ parentId: container, title: t("dialogs.newTemplate") });
  };

  const applyBuiltin = (tpl: BuiltinTemplate, saveAsUserTemplate = false) => {
    if (createFromBuiltin(state, tpl, saveAsUserTemplate)) setPreview(null);
  };

  return (
    <div className="view">
      <TopBar>
        <span className="topbar-title">{t("dialogs.templates")}</span>
      </TopBar>
      <div className="page-scroll">
        <div className="collection templates-view">
          <header className="collection-header">
            <h1>{t("dialogs.templates")}</h1>
            <p className="muted">{t("templatesView.subtitle")}</p>
            <div className="templates-view-bar">
              <label className="search-field">
                <Search size={18} strokeWidth={1.75} />
                <input
                  type="search"
                  placeholder={t("templatesView.search")}
                  aria-label={t("templatesView.search")}
                  value={query}
                  spellCheck={false}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && matching[0]) openPage(matching[0].id);
                    if (event.key === "Escape") setQuery("");
                  }}
                />
              </label>
              <button type="button" className="button primary" onClick={newTemplate}>
                <Plus size={15} strokeWidth={1.75} /> {t("dialogs.newTemplate")}
              </button>
            </div>
          </header>

          {templates.length > 0 && (
            <section className="tpl-section">
              <h2 className="section-label">Your templates</h2>
              {matching.length === 0 ? (
                <div className="empty-state compact">
                  <Search size={24} strokeWidth={1.75} />
                  <p>{t("templatesView.noMatch")}</p>
                </div>
              ) : (
                <>
                  <ul className="link-list">
                    {listed.shown.map((page) => (
                      <li key={page.id} className="trash-row">
                        <button
                          type="button"
                          className="link-row"
                          data-page-id={page.id}
                          onClick={() => openPage(page.id)}
                          onContextMenu={(event) => {
                            event.preventDefault();
                            setMenu({
                              id: page.id,
                              anchor: new DOMRect(event.clientX, event.clientY, 0, 0),
                            });
                          }}
                        >
                          <span className="tree-icon">
                            <PageIcon page={page} />
                          </span>
                          <span className="link-row-title">
                            {displayTitle(page)}
                            {page.tags.length > 0 && (
                              <span className="templates-view-tags">
                                {page.tags.slice(0, 6).map((tag) => (
                                  <span key={tag} className={`tag-chip ${tagClass(tag)}`}>
                                    #{tag}
                                  </span>
                                ))}
                              </span>
                            )}
                          </span>
                          <span className="link-row-meta">{relativeTime(page.updatedAt)}</span>
                        </button>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="button small"
                            onClick={() => createFromTemplate(page.id, null)}
                          >
                            <FilePlus2 size={14} strokeWidth={1.75} /> {t("templatesView.use")}
                          </button>
                          <button
                            type="button"
                            className="icon-button small"
                            aria-label={t("pageMenu.pageOptions")}
                            title={t("pageMenu.pageOptions")}
                            aria-haspopup="menu"
                            onClick={(event) => setMenu({ id: page.id, anchor: event.currentTarget })}
                          >
                            <MoreHorizontal size={15} strokeWidth={1.75} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  {listed.more}
                </>
              )}
            </section>
          )}

          <section className="tpl-section">
            <div className="tpl-section-head">
              <h2 className="section-label">Built-in offline templates</h2>
              <div className="tpl-categories" role="tablist" aria-label="Template categories">
                {(["All", ...TEMPLATE_CATEGORIES] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={category === cat}
                    className={`tpl-cat-pill${category === cat ? " is-active" : ""}`}
                    onClick={() => setCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {matchingBuiltins.length === 0 ? (
              <div className="empty-state compact">
                <LayoutTemplate size={24} strokeWidth={1.75} />
                <p>No built-in templates match your filter.</p>
              </div>
            ) : (
              <div className="tpl-grid">
                {matchingBuiltins.map((tpl) => (
                  <article key={tpl.id} className="tpl-card">
                    <div className="tpl-card-head">
                      <span className="tpl-card-icon" aria-hidden="true">
                        {tpl.icon}
                      </span>
                      <span className="tpl-card-cat">{tpl.category}</span>
                    </div>
                    <h3 className="tpl-card-title">{tpl.title}</h3>
                    <p className="tpl-card-desc">{tpl.description}</p>
                    <div className="tpl-card-actions">
                      <button
                        type="button"
                        className="button small"
                        onClick={() => setPreview(tpl)}
                      >
                        <Eye size={14} strokeWidth={1.75} /> Preview
                      </button>
                      <button
                        type="button"
                        className="button small primary"
                        onClick={() => applyBuiltin(tpl)}
                      >
                        Use
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {preview && (
            <Dialog title={`${preview.icon} ${preview.title}`} onClose={() => setPreview(null)}>
              <div className="tpl-preview-body">
                <p className="muted">{preview.description}</p>
                <div className="tpl-preview-box">
                  <span className="tpl-preview-label">Included sections</span>
                  <ul>
                    {preview.previewLines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
                <div className="button-row tpl-preview-actions">
                  <button
                    type="button"
                    className="button"
                    onClick={() => applyBuiltin(preview, true)}
                  >
                    Save to my templates
                  </button>
                  <button
                    type="button"
                    className="button primary"
                    onClick={() => applyBuiltin(preview)}
                  >
                    Create page
                  </button>
                </div>
              </div>
            </Dialog>
          )}

          {menu && (
            <Menu
              anchor={menu.anchor}
              label={t("pageMenu.pageOptions")}
              entries={pageMenuEntries(menu.id, () => {
                setUi({ focusTitle: menu.id });
                openPage(menu.id);
              })}
              onClose={() => setMenu(null)}
            />
          )}
        </div>
      </div>
    </div>
  );
}
