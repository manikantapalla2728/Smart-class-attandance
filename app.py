import base64
import io
import json
import os
import hashlib
import secrets
from flask import Flask, request, jsonify, session
from flask_cors import CORS
from PIL import Image
import face_recognition
import numpy as np

app = Flask(__name__)
app.secret_key = secrets.token_hex(32)
CORS(app, resources={r"/*": {"origins": "*"}}, supports_credentials=True)

TEACHERS_FILE = "teachers.json"

def load_teachers():
    if not os.path.exists(TEACHERS_FILE):
        return {}
    with open(TEACHERS_FILE, "r") as f:
        return json.load(f)

def save_teachers(teachers):
    with open(TEACHERS_FILE, "w") as f:
        json.dump(teachers, f, indent=2)

def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()

@app.route("/auth/signup", methods=["POST"])
def signup():
    try:
        data = request.get_json()
        name = data.get("name", "").strip()
        email = data.get("email", "").strip().lower()
        password = data.get("password", "").strip()
        subject = data.get("subject", "").strip()
        if not all([name, email, password]):
            return jsonify({"success": False, "error": "Name, email and password are required"})
        if len(password) < 6:
            return jsonify({"success": False, "error": "Password must be at least 6 characters"})
        teachers = load_teachers()
        if email in teachers:
            return jsonify({"success": False, "error": "Email already registered"})
        teachers[email] = {"name": name, "email": email, "password": hash_password(password), "subject": subject}
        save_teachers(teachers)
        return jsonify({"success": True, "teacher": {"name": name, "email": email, "subject": subject}})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)})

@app.route("/auth/login", methods=["POST"])
def login():
    try:
        data = request.get_json()
        email = data.get("email", "").strip().lower()
        password = data.get("password", "").strip()
        if not email or not password:
            return jsonify({"success": False, "error": "Email and password required"})
        teachers = load_teachers()
        if email not in teachers:
            return jsonify({"success": False, "error": "No account found with this email"})
        teacher = teachers[email]
        if teacher["password"] != hash_password(password):
            return jsonify({"success": False, "error": "Incorrect password"})
        return jsonify({"success": True, "teacher": {"name": teacher["name"], "email": teacher["email"], "subject": teacher.get("subject", "")}})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)})

@app.route("/auth/check", methods=["GET"])
def check():
    return jsonify({"success": True, "status": "ok"})

def base64_to_rgb_array(b64_string):
    if "," in b64_string:
        b64_string = b64_string.split(",")[1]
    img_bytes = base64.b64decode(b64_string)
    img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
    return np.array(img, dtype=np.uint8)

def file_to_rgb_array(file_storage):
    img = Image.open(file_storage).convert("RGB")
    return np.array(img, dtype=np.uint8)

@app.route("/process", methods=["POST"])
def process():
    try:
        students_json = request.form.get("students", "[]")
        try:
            students = json.loads(students_json)
        except Exception:
            return jsonify({"present": [], "boxes": [], "error": "Invalid students JSON"})
        class_file = request.files.get("class_image")
        if class_file is None:
            return jsonify({"present": [], "boxes": [], "error": "No class image uploaded"})
        try:
            class_array = file_to_rgb_array(class_file)
        except Exception as e:
            return jsonify({"present": [], "boxes": [], "error": f"Cannot read class image: {str(e)}"})
        class_locations = face_recognition.face_locations(class_array)
        if not class_locations:
            return jsonify({"present": [], "boxes": [], "error": "No faces detected in class image"})
        class_encodings = face_recognition.face_encodings(class_array, class_locations)
        student_encodings = []
        valid_rolls = []
        for student in students:
            roll = student.get("roll", "").strip()
            img_b64 = student.get("image", "")
            if not roll or not img_b64:
                continue
            try:
                arr = base64_to_rgb_array(img_b64)
                encs = face_recognition.face_encodings(arr)
                if encs:
                    student_encodings.append(encs[0])
                    valid_rolls.append(roll)
            except Exception:
                continue
        if not student_encodings:
            return jsonify({"present": [], "boxes": [[t, r, b, l] for (t, r, b, l) in class_locations], "error": "No valid student faces found"})
        present = []
        tolerance = 0.62
        for class_enc, loc in zip(class_encodings, class_locations):
            distances = face_recognition.face_distance(student_encodings, class_enc)
            best_idx = int(np.argmin(distances))
            if distances[best_idx] <= tolerance:
                roll = valid_rolls[best_idx]
                if roll not in present:
                    present.append(roll)
        all_boxes = [[t, r, b, l] for (t, r, b, l) in class_locations]
        return jsonify({"present": present, "boxes": all_boxes})
    except Exception as e:
        return jsonify({"present": [], "boxes": [], "error": str(e)})

@app.route("/ping", methods=["GET"])
def ping():
    return jsonify({"status": "ok"})

if __name__ == "__main__":
    app.run(debug=True, port=5000)
