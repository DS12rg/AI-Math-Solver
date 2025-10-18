from flask import Flask, render_template, request, jsonify, session, redirect
from werkzeug.security import generate_password_hash, check_password_hash
from PIL import Image
from io import BytesIO
import os
import base64
import sqlite3
import openai
import logging
import json

app = Flask(__name__)
app.secret_key = 'secret_key'

#OpenAI API key
openai.api_key = os.getenv("OPENAI_API_KEY")
logging.basicConfig(level=logging.DEBUG)

#database initialization
def init_db():
    #establishing a connection to a db using a context manager
    with sqlite3.connect('app.db') as conn:
        cursor = conn.cursor()
        
        #create a Users table 
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS users (
                user_id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE,
                password TEXT
            )
        ''')
        
        #create a problems table
        cursor.execute('''
            CREATE TABLE IF NOT EXISTS problems (
                problem_id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                problem_text TEXT,
                answer TEXT,
                numerical_solution TEXT,
                explanation TEXT,
                FOREIGN KEY(user_id) REFERENCES users(user_id)
            )
        ''')
        
        #commit changes
        conn.commit()

# Initialize the database
init_db()


def parse_response(response_text):
    try:
        logging.debug(f"OpenAI Response: {response_text}")
        
        #clean reposnse by rmoving chars
        cleaned_response = response_text.strip("```json").strip("```").strip()
        
        # Attempt to parse the cleaned response as JSON
        resp = json.loads(cleaned_response)
        answer = resp.get("answer", "").strip()
        numerical_solution = resp.get("numerical_solution", "").strip()
        explanation = resp.get("text_explanation", "").strip()
        return answer, numerical_solution, explanation

    except json.JSONDecodeError as e:
        logging.error(f"Error parsing response: {e}")
        logging.debug("Attempting fallback by cleaning control characters from response.")
        
        # remove non-printable characters and retry
        clean_response = ''.join(c for c in response_text if c.isprintable())
        try:
            resp = json.loads(clean_response)
            answer = resp.get("answer", "").strip()
            numerical_solution = resp.get("numerical_solution", "").strip()
            explanation = resp.get("text_explanation", "").strip()
            return answer, numerical_solution, explanation
        except Exception as fallback_error:
            logging.error(f"Fallback parsing also failed: {fallback_error}")
            return None  #return none as a failure


@app.route('/')
def index():
    if 'user_id' in session:
        return redirect('/solver')
    return render_template('index.html')

@app.route('/login', methods=['POST']) #route for user login
def login():
    #retrieval of login and password
    username = request.form['username']
    password = request.form['password']

    #connection to db
    try:
        with sqlite3.connect('app.db') as conn:
            cursor = conn.cursor() #creation of a cursor 
            cursor.execute('SELECT user_id, password FROM users WHERE username = ?', (username,)) #quesry for the user with provided username
            user = cursor.fetchone()  #fetch user's record

        #check if user exists and the password mathces
        if user and check_password_hash(user[1], password): #verify hashed password 
            session['user_id'] = user[0]  #stores the user's id in the session
            return jsonify({'status': 'success'})  #message of success to a cloent 

        #message of an error if user doesnt exist/ password doesnt match 
        return jsonify({'status': 'error', 'message': 'Invalid credentials'})

    except Exception as e:
        # Handle any errors
        logging.error(f"Error during login: {e}")
        return jsonify({'status': 'error', 'message': 'An error occurred during login'})

@app.route('/solver')
def solver():
    if 'user_id' not in session:
        return redirect('/')
    return render_template('index.html')

@app.route('/signup', methods=['POST'])#route for signup function
#sign up function
def signup():
    #username and password from the sign up form
    username = request.form['username']
    password = request.form['password']
    #request.from retrieves the input data sent in the POST request
    logging.debug(f"Signup attempt: Username={username}, Password={password}")

    hashed_password = generate_password_hash(password, method='pbkdf2:sha256') #hashing password for security purposes 

    try:
        #connection to database
        with sqlite3.connect('app.db') as conn:  #automatic closing of conection 
            cursor = conn.cursor() #cursor creation 
            #adding new user to db
            cursor.execute('INSERT INTO users (username, password) VALUES (?, ?)', (username, hashed_password))
            conn.commit() #save changes to db
            logging.debug("User successfully added to the database.")
            ##message to client about succesful sign up
            return jsonify({'status': 'success'})

    except sqlite3.IntegrityError as e: #no duplicate usernames
        logging.error(f"Database error: {e}")
        #error message to client
        return jsonify({'status': 'error', 'message': 'Username already exists'})

    except Exception as e:
        # handke any errors
        logging.error(f"Unexpected error during signup: {e}")
        return jsonify({'status': 'error', 'message': 'An error occurred during signup'})

@app.route('/upload_image', methods=['POST']) #route for uploading image
def upload_image():
    #check if image is present in the request
    if 'image' not in request.files:
        return jsonify({"error": "No file part"}), 400  #erorr message

    #get the image file
    file = request.files['image']
    if file.filename == '': #check if file is selected 
        return jsonify({"error": "No selected file"}), 400 #error message 

    try:
        #preprocess the image
        image = Image.open(file).convert("L")  # Convert to grayscale
        buffered = BytesIO() #create a buffer for saving the processed image
        image.save(buffered, format="PNG") #save image as PNG to buffer
        img_base64 = base64.b64encode(buffered.getvalue()).decode('utf-8') #Encode the image as Base64

        #send the base64 to OpenAI
        ocr_response = openai.ChatCompletion.create(
            model="gpt-4o-mini",  #chat gpt model (3.5-turbo don't have good OCR)
            messages=[
                {
                    "role": "user",  #user role for API request
                    "content": [
                        {"type": "text", "text": "what is in this image?"},  #prompt for OCR
                        {
                            "type": "image_url",#send an image in Base64 
                            "image_url": {"url": f"data:image/png;base64,{img_base64}"},
                        },
                    ],
                }
            ],
        )

        #log and return the extracted text
        extracted_text = ocr_response['choices'][0]['message']['content']
        logging.debug(f"Extracted Text: {extracted_text}")
        if not extracted_text.strip():
            return jsonify({"error": "No valid problem found in the image."}), 400 #error message

        #return the extracted text 
        return jsonify({"response": extracted_text.strip()})
    except Exception as e:
        #Handle any errors
        logging.error(f"Error during image processing: {e}")
        return jsonify({"error": "An error occurred while processing the image"}), 500  #error message

@app.route('/submit', methods=['POST']) #route for sumbit function
def submit():
    logging.debug("Submit route called")

    #check if user authorized
    if 'user_id' not in session: 
        logging.debug("Unauthorized access attempt")
        return jsonify({'error': 'Unauthorized'}), 403  #error message

    data = request.get_json() #JSON data sent in the request
    logging.debug(f"Raw request data: {data}")#log raw request payload
    problem = data.get('problem', '').strip() #extract the math problem (clean the input up)
    logging.debug(f"Received problem: {problem}") #log received problem

    #check if no problem provided
    if not problem:
        return jsonify({'error': 'No problem provided'}), 400 #error message

    #connection to db
    with sqlite3.connect('app.db') as conn:
        cursor = conn.cursor() #creation of a cursor 
        #Check how many times the problem has been submitted
        cursor.execute('''
            SELECT COUNT(*) FROM problems
            WHERE problem_text = ? AND user_id = ?
        ''', (problem, session['user_id']))
        count = cursor.fetchone()[0] #count result fetch

    #prompt for OpenAI
    prompt = f"""
    Please solve the following math problem: {problem}, and give your response in JSON format with the shape {{
        "answer": "text",
        "numerical_solution": "text, where you show all of the calculations you did, but do not include any text explanation to it",
        "text_explanation": "text, where you privde all of the text explanation but do not include calculations"
    }}.
    """
    try:
        # Call the OpenAI API with the math problem prompt
        logging.debug("Sending prompt to OpenAI API")
        response = openai.ChatCompletion.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
        )
        logging.debug("Received response from OpenAI API")
        
        # Extract and clean up the API response
        message_content = response['choices'][0]['message']['content'].strip()
        logging.debug(f"OpenAI API Response: {message_content}")

        # Parse the response
        parsed_response = parse_response(message_content)
        if not parsed_response:
            logging.error("Failed to parse OpenAI API response")
            return jsonify({'error': 'Failed to parse OpenAI response'}), 500

        answer, numerical_solution, explanation = parsed_response

        # Ensure the parsed response is valid
        if not answer:
            logging.error("Parsed response is missing required fields")
            return jsonify({'error': 'Invalid response format from OpenAI'}), 500

        # Insert the problem and response into the database
        with sqlite3.connect('app.db') as conn:
            cursor = conn.cursor()
            cursor.execute('''
                INSERT INTO problems (user_id, problem_text, answer, numerical_solution, explanation)
                VALUES (?, ?, ?, ?, ?)
            ''', (session['user_id'], problem, answer, numerical_solution, explanation))
            conn.commit()

        # Return the response with additional metadata
        return jsonify({
            'answer': answer,
            'numerical_solution': numerical_solution,
            'text_explanation': explanation,
            'repeat_count': count
        })

    except openai.error.OpenAIError as e:
        logging.error(f"OpenAI API error: {e}")
        return jsonify({'error': 'OpenAI API error. Please try again later.'}), 500
    except Exception as e:
        logging.error(f"General error during submission: {e}")
        return jsonify({'error': 'An internal server error occurred. Please try again later.'}), 500

@app.route('/history', methods=['GET'])
def history():
    #check if user loggd in 
    if 'user_id' not in session:
        return jsonify({'error': 'Unauthorized'}), 403

    user_id = session['user_id'] #current user's id
    conn = sqlite3.connect('app.db') #connection to SQLite db
    cursor = conn.cursor() #creation of cursor 
    #Query for db 
    cursor.execute('''
        SELECT problem_text, answer, numerical_solution, explanation
        FROM problems
        WHERE user_id = ? 
        ORDER BY problem_id DESC 
    ''', (user_id,))
    problems = cursor.fetchall() #Fetch all mathching rows from the query 
    conn.close() #close connection
    #fetch results in a list of dicc
    history = [
        {'problem_text': row[0], 'answer': row[1], 'numerical_solution': row[2], 'explanation': row[3]}
        for row in problems
    ]
    #return the formatted history
    return jsonify(history)

if __name__ == '__main__':
    app.run(debug=True)
