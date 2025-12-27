# 🚀 Firebase CI/CD Pipeline Guide
### Automated Deployment with GitHub Actions

This guide explains how to set up a professional CI/CD (Continuous Integration / Continuous Deployment) pipeline. This will allow you to push code to GitHub and have it automatically deploy to multiple restaurant projects on Firebase without manual commands.

---

## 🛠 1. Prerequisites
1.  **GitHub Repository**: Your code must be hosted on GitHub.
2.  **Firebase CLI**: Installed on your local machine.
3.  **Firebase Service Account Key**:
    *   Go to [Firebase Console](https://console.firebase.google.com/) > Project Settings > Service Accounts.
    *   Click **"Generate New Private Key"**. This downloads a JSON file.
    *   **Keep this safe!** Don't upload it to GitHub.

---

## 🔐 2. Setting Up GitHub Secrets
To allow GitHub to deploy to your Firebase, you need to give it the "Keys."
1.  Go to your GitHub Repo > **Settings** > **Secrets and variables** > **Actions**.
2.  Click **"New repository secret"**.
3.  Name it: `FIREBASE_SERVICE_ACCOUNT_RESTAURANT_PROJECT_DE4EC`.
4.  Paste the **entire content** of the JSON key you downloaded earlier.

---

## 📋 3. Creating the Pipeline (The Workflow)
Create a file at `.github/workflows/deploy.yml` in your project root.

### Example: Multi-Project Auto-Deployer
```yaml
name: Deploy to Firebase
on:
  push:
    branches:
      - main  # Deployment triggers when you push to the main branch

jobs:
  deploy_customer:
    name: Build & Deploy Customer App
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Repo
        uses: actions/checkout@v4

      - name: Install Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Install Dependencies
        run: |
          cd customer
          pnpm install

      - name: Build Project
        run: |
          cd customer
          pnpm build

      - name: Deploy to Firebase Hosting
        uses: FirebaseExtended/action-hosting-deploy@v0
        with:
          repoToken: '${{ secrets.GITHUB_TOKEN }}'
          firebaseServiceAccount: '${{ secrets.FIREBASE_SERVICE_ACCOUNT_RESTAURANT_PROJECT_DE4EC }}'
          projectId: resturant-project-de4ec
          entryPoint: ./customer  # Point to the sub-folder

  deploy_admin:
    name: Build & Deploy Admin POS
    runs-on: ubuntu-latest
    needs: deploy_customer # Ensures admin deploys after customer is successful
    steps:
      - name: Checkout Repo
        uses: actions/checkout@v4

      - name: Install Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Install Dependencies
        run: |
          cd admin
          pnpm install

      - name: Build Project
        run: |
          cd admin
          pnpm build

      - name: Deploy to Firebase Hosting (Admin Site)
        uses: FirebaseExtended/action-hosting-deploy@v0
        with:
          repoToken: '${{ secrets.GITHUB_TOKEN }}'
          firebaseServiceAccount: '${{ secrets.FIREBASE_SERVICE_ACCOUNT_RESTAURANT_PROJECT_DE4EC }}'
          projectId: resturant-project-de4ec
          target: admin-target # Use the hosting target we set up
          entryPoint: ./admin
```

---

## 🔥 4. Handling Database (Firestore) & Security Rules
You can also automate your Database Rules and Indexes so they are never lost.

1.  **Rules File**: Create `firestore.rules` in your project root.
2.  **Deployment**: Add this line to your workflow's deploy step:
    ```bash
    firebase deploy --only firestore:rules,firestore:indexes
    ```

---

## 🔄 5. How to handle 50 Restaurants?
Instead of hardcoding the Project ID, you can use a **Matrix Strategy**. This tells GitHub: *"Run this deployment code 50 times, each time using a different Project ID and different Secret Key."*

### Matrix Example (Advanced):
```yaml
strategy:
  matrix:
    restaurant: [hafiz-sons, pizza-max, burger-o]
deploy_all:
  runs-on: ubuntu-latest
  steps:
    - name: Deploy to ${{ matrix.restaurant }}
      run: firebase deploy --project ${{ matrix.restaurant }} --token ${{ secrets.FIREBASE_TOKEN }}
```

---

## ✅ Benefits of this Pipeline
*   **Confidence**: Every time you push a fix, it goes live in 2-3 minutes.
*   **Safety**: If the `build` fails, the pipeline stops. It won't deploy "broken" code to the restaurant.
*   **Scalability**: One developer (You) can manage updates for 100+ clients by just typing `git push`.

**Alhumdullilah!** You are now ready to operate like a professional software agency.
