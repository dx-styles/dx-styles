import { Cover } from "../components/Cover";
import { Footer } from "../components/Footer";
import { Header } from "../components/Header";
import { Title } from "../components/Title";
import { formatDate } from "../format";
import { heading, lead, textLink, wrap } from "../styles/layout.styles";
import { prose } from "../styles/prose.styles";
import { blogIndex, postPage } from "./Blog.styles";
import { Pager } from "./Pager";
import type { PostSummary } from "./PostCards";
import type { View } from "./views";

export const BlogIndex = ({ posts }: { readonly posts: readonly PostSummary[] }): JSX.Element => {
  const classes = blogIndex();
  return (
    <>
      <Header current="blog" />
      <main id="main" className={`${wrap} ${classes.root}`}>
        <div className={classes.intro}>
          <h1 className={heading}>Blog</h1>
          <p className={lead}>
            Releases, measurements and the state of CSS at build time. There is an{" "}
            <a className={textLink} href="/rss.xml">
              RSS feed
            </a>
            .
          </p>
        </div>
        <div className={classes.list}>
          {posts.map((post) => (
            <article key={post.slug} className={classes.post}>
              <Cover slug={post.slug} width={560} height={300} />
              <div>
                <time className={classes.date} dateTime={post.date}>
                  {formatDate(post.date)}
                </time>
                <h2 className={classes.title}>
                  <a href={`/blog/${post.slug}/`}>
                    <Title>{post.title}</Title>
                  </a>
                </h2>
                <p className={classes.body}>{post.description}</p>
              </div>
            </article>
          ))}
        </div>
      </main>
      <Footer />
    </>
  );
};

export const PostPage = ({ newer, older, post }: Extract<View, { kind: "post" }>): JSX.Element => {
  const classes = postPage();
  return (
    <>
      <Header current="blog" />
      <Cover className={classes.cover} slug={post.slug} width={1440} height={300} />
      <main id="main" className={wrap}>
        <article className={classes.root}>
          <header className={classes.head}>
            <h1 className={classes.title}>
              <Title>{post.title}</Title>
            </h1>
            <p className={classes.meta}>
              <time dateTime={post.date}>{formatDate(post.date)}</time>, by Anton Evzhakov
            </p>
          </header>
          <div className={prose} dangerouslySetInnerHTML={{ __html: post.html }} />
          <div className={classes.foot}>
            <Pager folder="/blog/" before={older} after={newer} labels={["Older", "Newer"]} />
          </div>
        </article>
      </main>
      <Footer />
    </>
  );
};
