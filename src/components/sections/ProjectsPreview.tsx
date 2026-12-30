import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, FolderPlus, Pencil, Trash2, X } from 'lucide-react';
import { FermiumLogo } from '../brand/FermiumLogo';
import type { ProjectCategoryKey, ProjectSlot } from '../../types';
import { fallbackProjectCovers } from '../../data/projects';
import { useLanguage } from '../../i18n/LanguageContext';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { useSiteContent } from '../../context/SiteContentContext';
import { SectionHeading } from '../ui/SectionHeading';
import { ProjectFormModal } from '../admin/lazyModals';

const STATUS_LABELS = {
  planned: { it: 'Pianificato', en: 'Planned' },
  'in-progress': { it: 'In corso', en: 'In progress' },
  completed: { it: 'Completato', en: 'Completed' },
} as const;

/** Visitors only see details that exist; staff also see which ones are missing. */
const ProjectDetails: React.FC<{ slot: ProjectSlot; isIt: boolean; showMissing: boolean }> = ({
  slot,
  isIt,
  showMissing,
}) => {
  const rows: { label: string; value: React.ReactNode }[] = [
    {
      label: isIt ? 'Stato' : 'Status',
      value: slot.status ? STATUS_LABELS[slot.status]?.[isIt ? 'it' : 'en'] : null,
    },
    { label: isIt ? 'Versione Minecraft' : 'Minecraft version', value: slot.version },
    { label: isIt ? 'Data' : 'Date', value: slot.projectDate },
    { label: 'Record', value: isIt ? slot.recordIt : slot.recordEn },
    { label: isIt ? 'Versione del record' : 'Record version', value: slot.recordVersion },
    {
      label: isIt ? 'Fonte del record' : 'Record source',
      value:
        slot.recordSource && /^https?:\/\//i.test(slot.recordSource) ? (
          <a
            className="text-accent-cyan underline hover:text-accent-cyan-hover"
            href={slot.recordSource}
            target="_blank"
            rel="noopener noreferrer"
          >
            {isIt ? 'Apri la fonte' : 'Open source'}
          </a>
        ) : null,
    },
  ];
  const visible = showMissing ? rows : rows.filter((row) => row.value);
  if (visible.length === 0) return null;

  return (
    <dl className="mt-4 border-t border-white/10 pt-3 space-y-1 text-sm">
      {visible.map((row) => (
        <div key={row.label} className="flex flex-wrap gap-x-1.5">
          <dt className="font-medium text-text-primary">{row.label}:</dt>
          <dd className="text-text-secondary">
            {row.value || (isIt ? 'da compilare' : 'to be filled in')}
          </dd>
        </div>
      ))}
    </dl>
  );
};

export const ProjectsPreview: React.FC = () => {
  const { lang, t } = useLanguage();
  const isIt = lang === 'it';
  const { isAdmin } = useAdminAuth();
  const { projects, saveProject, moveProject, deleteProject } = useSiteContent();

  const [selectedCategory, setSelectedCategory] = useState<ProjectCategoryKey>('all');
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingProject, setEditingProject] = useState<ProjectSlot | null>(null);
  const [reorderingId, setReorderingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const categories: ProjectCategoryKey[] = [
    'all',
    'perimeters',
    'redstone',
    'storage',
    'farms',
  ];

  const filteredSlots =
    selectedCategory === 'all'
      ? projects
      : projects.filter((slot) => slot.category === selectedCategory);

  const asRows = filteredSlots.length <= 4;

  const handleMoveProject = async (id: string, targetPosition: number) => {
    if (reorderingId) return;
    setActionError(null);
    setReorderingId(id);
    try {
      await moveProject(id, targetPosition);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setReorderingId(null);
    }
  };

  const handleDeleteProject = async (slot: ProjectSlot) => {
    const label = isIt ? slot.titleIt : slot.titleEn;
    const msg = isIt
      ? `Eliminare il progetto "${label}"?`
      : `Delete project "${label}"?`;
    if (!window.confirm(msg)) return;
    setActionError(null);
    try {
      await deleteProject(slot.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <section
      id="projects"
      className="relative py-24 sm:py-28 bg-bg-main"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 text-left">
          <div className="max-w-3xl">
            <SectionHeading title={t.projects.title} accent={t.projects.titleAccent} subtitle={t.projects.subtitle} />
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setEditingProject(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-accent-cyan text-[#061018] font-heading font-semibold text-xs sm:text-sm hover:bg-accent-cyan-hover shadow-glow-cyan transition-all cursor-pointer active:scale-[0.97] whitespace-nowrap self-start md:self-auto"
            >
              <FolderPlus className="w-4 h-4" />
              <span>{isIt ? '+ Aggiungi Progetto' : '+ Add Project'}</span>
            </button>
          )}
        </div>

        {actionError && (
          <div className="mb-6 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span>{actionError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-rose-200/80 hover:text-white cursor-pointer"
              aria-label={isIt ? 'Chiudi errore' : 'Dismiss error'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2 mb-8">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            const count =
              cat === 'all'
                ? projects.length
                : projects.filter((s) => s.category === cat).length;
            if (count === 0 && cat !== 'all') return null;

            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium transition-[background-color,color,border-color,box-shadow,transform] duration-150 cursor-pointer active:scale-[0.96] whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan/80 ${
                  active
                    ? 'bg-accent-cyan text-[#061018] font-semibold shadow-glow-cyan'
                    : 'bg-white/[0.04] text-text-secondary border border-white/10 hover:text-text-primary hover:bg-white/[0.07]'
                }`}
              >
                <span>{t.projects.categories[cat]}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                    active ? 'bg-[#061018]/15 text-[#061018]' : 'bg-white/[0.06] text-text-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* A few projects get a full-width row each; longer lists fall back to a card grid. */}
        <div className={asRows ? 'space-y-2' : 'grid grid-cols-1 md:grid-cols-2 gap-2'}>
          {filteredSlots.map((slot, idx) => {
            const title = lang === 'it' ? slot.titleIt : slot.titleEn;
            const desc = lang === 'it' ? slot.descIt : slot.descEn;
            const cover = slot.coverImage || fallbackProjectCovers[slot.id];
            const globalIndex = projects.findIndex((p) => p.id === slot.id);
            const prevVisible = idx > 0 ? filteredSlots[idx - 1] : null;
            const nextVisible = idx < filteredSlots.length - 1 ? filteredSlots[idx + 1] : null;
            const prevGlobalPos = prevVisible
              ? projects.findIndex((p) => p.id === prevVisible.id) + 1
              : 1;
            const nextGlobalPos = nextVisible
              ? projects.findIndex((p) => p.id === nextVisible.id) + 1
              : projects.length;

            return (
              <article
                key={slot.id}
                className={`group bg-bg-secondary flex flex-col ${
                  asRows ? `lg:grid lg:grid-cols-12 ${idx % 2 === 1 ? 'lg:[direction:rtl]' : ''}` : ''
                }`}
              >
                <div
                  className={`relative overflow-hidden aspect-[16/10] ${
                    asRows ? 'lg:col-span-7 lg:aspect-auto lg:min-h-[26rem]' : ''
                  } ${cover ? 'bg-bg-card' : 'chunk-grid'}`}
                >
                  {cover ? (
                    <img
                      src={cover}
                      alt={title}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      loading="lazy"
                    />
                  ) : (
                    <FermiumLogo play="enter" className="absolute inset-0 m-auto w-44 sm:w-56" />
                  )}
                </div>

                <div
                  className={`p-6 sm:p-8 text-left ${
                    asRows ? 'lg:col-span-5 lg:p-10 lg:[direction:ltr] flex flex-col justify-center' : ''
                  }`}
                >
                    {isAdmin && (
                      <div className="flex items-center gap-1 mb-4">
                        <span className="px-2 py-1 rounded-lg bg-[#071318]/85 border border-white/15 text-[10px] font-mono text-accent-cyan backdrop-blur-md">
                          #{globalIndex >= 0 ? globalIndex + 1 : slot.slotNumber}
                        </span>
                        <button
                          type="button"
                          disabled={idx === 0 || reorderingId !== null}
                          onClick={() => handleMoveProject(slot.id, prevGlobalPos)}
                          aria-label={isIt ? `Sposta ${title} prima` : `Move ${title} earlier`}
                          title={isIt ? 'Sposta prima' : 'Move earlier'}
                          className="p-1.5 rounded-lg bg-[#071318]/85 border border-white/15 text-text-secondary hover:text-accent-cyan hover:border-accent-cyan/50 backdrop-blur-md transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === filteredSlots.length - 1 || reorderingId !== null}
                          onClick={() => handleMoveProject(slot.id, nextGlobalPos)}
                          aria-label={isIt ? `Sposta ${title} dopo` : `Move ${title} later`}
                          title={isIt ? 'Sposta dopo' : 'Move later'}
                          className="p-1.5 rounded-lg bg-[#071318]/85 border border-white/15 text-text-secondary hover:text-accent-cyan hover:border-accent-cyan/50 backdrop-blur-md transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProject({
                              ...slot,
                              slotNumber: globalIndex >= 0 ? globalIndex + 1 : slot.slotNumber,
                            });
                            setModalOpen(true);
                          }}
                          aria-label={isIt ? `Modifica ${title}` : `Edit ${title}`}
                          title={isIt ? 'Modifica progetto' : 'Edit project'}
                          className="p-1.5 rounded-lg bg-[#071318]/85 border border-white/15 text-text-secondary hover:text-accent-cyan hover:border-accent-cyan/50 backdrop-blur-md transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(slot)}
                          aria-label={isIt ? `Elimina ${title}` : `Delete ${title}`}
                          title={isIt ? 'Elimina progetto' : 'Delete project'}
                          className="p-1.5 rounded-lg bg-[#071318]/85 border border-white/15 text-text-secondary hover:text-rose-400 hover:border-rose-500/50 backdrop-blur-md transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  <p className="text-sm text-accent-cyan">{t.projects.categories[slot.category]}</p>
                  <h3 className="mt-1 text-2xl sm:text-3xl font-heading font-bold text-text-primary">
                    {title}
                  </h3>
                  <p className="mt-4 text-base text-text-secondary leading-relaxed whitespace-pre-line">
                    {desc}
                  </p>
                  <ProjectDetails slot={slot} isIt={isIt} showMissing={isAdmin} />
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {isAdmin && (
        <React.Suspense fallback={null}>
          <ProjectFormModal
            isOpen={modalOpen}
            initialProject={editingProject}
            totalProjects={projects.length}
            onClose={() => {
              setModalOpen(false);
              setEditingProject(null);
            }}
            onSave={saveProject}
          />
        </React.Suspense>
      )}
    </section>
  );
};
