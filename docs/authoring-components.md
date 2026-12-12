# Authoring components

## Where should it live?

If it's a component used widely, it should have a headless version in @week0/ui
and typically a matching version in the environment it's called from.

If it's a component used for quizzes only it should live in quizzes

If it's a component used for meta tasks in content, it should live in
content/lib

If it's a one off component, such as one used for teaching a individual concept,
it should live in the lesson folder under a `components` dir next to
body.LANG.mdx.
