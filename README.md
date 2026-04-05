# Smart Attendance Face Recognition System

This is a ready-to-run Face Recognition Attendance System with a Cyberpunk UI. 
It supports multiple teachers - each teacher registers their own account and manages their own separate database of students.

## Prerequisites & Installation (Important for Windows Users)

This project relies on `face_recognition` which under the hood uses `dlib`. Installing `dlib` on Windows can be challenging without the right tools.

### Option 1: Standard Installation (Try this first)

1. Make sure you have Python installed (preferably version 3.8 to 3.11).
2. Open a terminal / command prompt in this directory (`smart/`).
3. Create a virtual environment and activate it:
   ```cmd
   python -m venv venv
   venv\Scripts\activate
   ```
4. Install dependencies:
   ```cmd
   pip install -r requirements.txt
   ```

### Option 2: Help with `dlib` errors (If Option 1 fails)

If you get errors during `pip install -r requirements.txt` about `cmake` or Visual Studio C++, it means you need to install C++ Build tools to compile `dlib`. To fix this quickly:

1. **Easiest Fix (Precompiled Wheel)**:
   Search online for "dlib .whl file for windows python 3.x" (e.g., from github.com/sachadee/Dlib), download it, and run:
   `pip install <path-to-downloaded.whl>`
   Then run `pip install face_recognition` again.

2. **Official Fix (Visual Studio Build Tools)**:
   - Install `cmake`: `pip install cmake`
   - Download **Visual Studio Build Tools 2022** from Microsoft.
   - Run the installer, select **"Desktop development with C++"** and install.
   - Once it finishes, run `pip install -r requirements.txt` again.

---

## Running the Application

1. Make sure your virtual environment is activated (`venv\Scripts\activate`).
2. Run the Flask backend server:
   ```cmd
   python backend\app.py
   ```
   (Keep this terminal window running)
3. Open your web browser and load the file directly:
   `file:///C:/Users/HP/Downloads/smart/frontend/auth.html` 
   or double-click the `auth.html` file in File Explorer.

---

## Moving to MongoDB in the Future

Currently, to make the prototype simple and ready-to-use, it uses `teachers.json` for Teacher Authentication and the browser's `localStorage` to securely keep student facial data separated.

If you are ready to configure **MongoDB**, you would take these specific steps:

### What are the requirements for MongoDB?
1. **Install MongoDB**: Download MongoDB Community Server and run it locally, or create a free cluster on MongoDB Atlas.
2. **Install PyMongo**: Run `pip install pymongo` in your python environment.

### Code Changes to make:

**In `backend/app.py`:**
1. Import `MongoClient` from `pymongo`.
2. Connect to the DB:
   ```python
   from pymongo import MongoClient
   client = MongoClient('mongodb://localhost:27017/') # Or your Atlas URI
   db = client['smart_attendance_db']
   teachers_collection = db['teachers']
   students_collection = db['students']
   ```
3. Replace the `teachers.json` logic in `/auth/signup` and `/auth/login` to query MongoDB using `teachers_collection.find_one({"email": email})` and `teachers_collection.insert_one(new_teacher)`.
4. Create new backend Endpoints (e.g., `/students/enroll` and `/students/list`) connected to MongoDB so that the frontend doesn't need to save student Base64 image data in `localStorage`. 

**In `frontend/app.js`:**
1. Change the `saveStudents()` and `loadStudents()` functions to perform `fetch()` API calls to your newly created `/students` backend endpoints, instead of using `localStorage.setItem` / `localStorage.getItem`.

By making these exact changes, you'll upgrade entirely from flat files and browser storage to a scalable NoSQL database.
