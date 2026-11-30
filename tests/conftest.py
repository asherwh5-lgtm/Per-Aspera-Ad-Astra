import os
import sys

# Make the `game` package importable without importing the add-on's
# top-level __init__.py (which needs Anki).
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
