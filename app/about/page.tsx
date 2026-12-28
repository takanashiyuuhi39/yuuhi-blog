import { ShelfAttribution } from "@/components/shelf-attribution";
import { hasAccess } from "@/lib/auth";
import { commentsEnv } from "@/lib/community-repository";
import { TwikooComments } from "@/components/twikoo-comments";
import { Title, Tags } from "@/components/cards";
import { Introduction } from "@/components/introduction";
import { Reveal } from "@/components/interactive";
import { ArrowUpRight } from "lucide-react";
import { getSiteConfig } from "@/lib/read-config";
export const metadata = { title: "关于" };
export default async function About() {
  const {
    config: { profile, about },
  } = await getSiteConfig();
  const envId = await commentsEnv(true);
  return (
    <div className="narrow">
      <Title title="关于我" en="About" />
      <article className="profile">
        <h2>{profile.name}</h2>
        <Introduction bio={profile.quote} furigana={profile.furigana} />
        {about.intro && <p className="personal-intro">{about.intro}</p>}
        {!!about.tags.length && <Tags tags={about.tags} />}
        {!!about.links.length && (
          <div className="flex flex-wrap gap-x-6">
            {about.links.map(({ name, url }, i) => (
              <a
                key={i}
                href={url}
                className="text-link"
                target="_blank"
                rel="noreferrer"
              >
                {name}
                <ArrowUpRight size={15} />
              </a>
            ))}
          </div>
        )}
      </article>
      {!!about.uses.length && (
        <Reveal className="mt-12">
          <h2>
            日常装备 <small>Uses</small>
          </h2>
          <div className="uses mt-4">
            {about.uses.map(({ category, name, description }, i) => (
              <p key={i}>
                {category}
                <span>
                  {name}
                  {description && " · " + description}
                </span>
              </p>
            ))}
          </div>
        </Reveal>
      )}
      <ShelfAttribution />
      {envId && (
        <TwikooComments
          envId={envId}
          path="/about"
          showAdmin={await hasAccess("admin")}
        />
      )}
    </div>
  );
}
