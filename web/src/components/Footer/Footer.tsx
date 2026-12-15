import { FirstCopyright } from "@week0/ui";
import { Link, absolutizeHref } from "~/components/Link";

export function Footer() {
  return (
    <footer class="mx-auto mt-2 max-w-6xl border-t border-background-offset px-8 py-6 space-y-4">
      <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-foreground-muted">
        <span>Issues or questions?</span>
        <FooterLink href="mailto:questions@kennan.dev">
          questions@kennan.dev
        </FooterLink>
        <span>·</span>
        <FooterLink href="https://github.com/week0-dev/week0.dev/issues">
          open an issue
        </FooterLink>
        <span>·</span>
        <FooterLink to="/discord">join the Discord</FooterLink>
        <span>·</span>
        <FooterLink to="/units/contributing/authoring/our-mdx-variant">
          contributing
        </FooterLink>
      </div>
      <FirstCopyright class="text-xs text-foreground-subtle" />
      <p class="text-xs text-foreground-subtle">
        AI agents: see <FooterLink href="/llms.txt">llms.txt</FooterLink>. Every
        lesson is also available as markdown by adding <code>.md</code> to its
        URL.
      </p>
      <p class="text-xs text-foreground-subtle">
        Lesson content is CC BY-NC-SA 4.0. Starter code is MIT-0. The platform
        is PolyForm Noncommercial 1.0.0. See{" "}
        <FooterLink to="/about">About</FooterLink> for the full text and why
        it's licensed this way. See also the{" "}
        <FooterLink to="/terms-of-service">Terms of Service</FooterLink> and{" "}
        <FooterLink to="/privacy-policy">Privacy Policy</FooterLink>.
      </p>
    </footer>
  );
}

const linkClass = "underline underline-offset-4 hover:text-primary";

function FooterLink(
  props: ({ href: string } | { to: string }) & { children: string },
) {
  if ("to" in props) {
    return (
      <Link to={props.to} class={linkClass}>
        {props.children}
      </Link>
    );
  }
  return (
    <a href={absolutizeHref(props.href)} class={linkClass}>
      {props.children}
    </a>
  );
}
