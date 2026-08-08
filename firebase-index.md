# Firebase Commands Reference

Quick reference for all Firebase deployment, indexing, and account management commands used in this project.

---

## 🔑 Account Management

Multiple Firebase accounts can be linked. Switch between them using `login:use`.

```bash
# Check which accounts are logged in
firebase login:list

# Switch to a specific account
firebase login:use flowsaas72@gmail.com
firebase login:use muhammadabdulllah505@gmail.com
```

---

## 🗄️ Firestore Indexes

> ⚠️ **Important:** Always pass the `--project <project-id>` flag. Without it, the CLI uses the `.firebaserc` default project (`shop-flow-87219`), which may cause `403 permission` errors if your account lacks access.

```bash
# Download current indexes from Firebase into firestore.indexes.json
firebase firestore:indexes --project shop-flow-87219 > firestore.indexes.json

# Deploy indexes from firestore.indexes.json to Firebase
firebase firestore:indexes:deploy --project shop-flow-87219
```

---

## 🚀 Hosting Deployment

```bash
# Deploy only hosting (default project from .firebaserc)
firebase deploy --only hosting

# Deploy hosting for a specific client project
firebase deploy --only hosting --project wow-ice-cream-parlour --account flowsaas72@gmail.com

# Deploy hosting for FlowSaas
firebase deploy --only hosting --project shop-flow-87219
```

---

## 🌿 Git Merge Workflow (Development → Main)

Merge the `development` branch into `main` and push both branches to remote.

```bash
git checkout main && git merge development && git push origin main && git checkout development && git push origin development
```

---

## 💡 Tips

- **Always specify `--project`** when working with a client project to avoid deploying to the wrong tenant.
- **`.firebaserc`** stores the default project and per-client hosting target mappings (e.g., `shop-flow-87219` → `flowsaas` hosting site).
- Switch the default project in `.firebaserc` → `projects.default` if you are working on a single project for a long session.
