import { ArrowUpRight, Download } from "lucide-react";
import Section from "./Section";
import ProjectGrid from "./ProjectGrid";
import { profile, experience, skills, writing, education } from "../data";
import "./content.css";

export default function Content({ onOpenProject }: { onOpenProject: (index: number) => void }) {
  return (
    <main className="shell">
      <ProjectGrid onOpenProject={onOpenProject} />

      <Section id="about" label="About">
        <p className="max-w-[62ch] text-lg leading-relaxed text-muted md:text-xl">{profile.about}</p>
        <a className="text-link mt-8" href={profile.cv} download={profile.cvFileName}>
          Download CV <Download size={16} aria-hidden="true" />
        </a>
      </Section>

      <Section id="experience" label="Experience">
        <div className="entries">
          {experience.map((e) => (
            <article key={e.title + e.at}>
              <div className="entry-heading">
                <h3>{e.title}</h3>
                <span>{e.when}</span>
              </div>
              <p className="mt-2">{e.at}{e.where && <span className="text-muted"> · {e.where}</span>}</p>
              {e.points && (
                <ul className="mt-5 max-w-[68ch] list-disc space-y-2 pl-4 leading-relaxed text-muted marker:text-accent">
                  {e.points.map((point) => <li key={point}>{point}</li>)}
                </ul>
              )}
            </article>
          ))}
        </div>
      </Section>

      <Section id="skills" label="Skills">
        <dl className="divide-y divide-line">
          {skills.map((s) => (
            <div key={s.label} className="grid gap-1 py-4 first:pt-0 last:pb-0 sm:grid-cols-[9rem_1fr]">
              <dt className="font-semibold">{s.label}</dt>
              <dd className="leading-relaxed text-muted">{s.value}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="writing" label="Writing">
        {writing.map((w) => (
          <article key={w.title}>
            <div className="entry-heading">
              <h3>{w.title}</h3>
              <span>{w.when}</span>
            </div>
            <p className="mt-4 max-w-[60ch] leading-relaxed text-muted">{w.sub}</p>
            <a className="text-link mt-6" href={w.link.href} target="_blank" rel="noreferrer">
              Read the paper <ArrowUpRight size={17} aria-hidden="true" />
            </a>
          </article>
        ))}
      </Section>

      <Section id="education" label="Education">
        <div className="entries">
          {education.map((ed) => (
            <article key={ed.title}>
              <div className="entry-heading">
                <h3>{ed.title}</h3>
                <span>{ed.when}</span>
              </div>
              <p className="mt-2 text-muted">{ed.sub}</p>
            </article>
          ))}
        </div>
      </Section>
    </main>
  );
}
