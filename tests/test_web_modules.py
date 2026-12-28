"""Keep browser updates from mixing cached storage and setlist module versions."""
import shutil
import subprocess
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

class WebModuleTests(unittest.TestCase):
    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_read_only_frost_detection(self):
        subprocess.run(['node',str(ROOT/'tests/js/onboarding.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_stock_firmware_connection_guidance(self):
        subprocess.run(['node',str(ROOT/'tests/js/connection_guidance.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_combined_model_library(self):
        subprocess.run(['node',str(ROOT/'tests/js/model_library.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_named_capture_selector(self):
        subprocess.run(['node',str(ROOT/'tests/js/live_model.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_storage_write_recovery(self):
        subprocess.run(['node',str(ROOT/'tests/js/storage_retries.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_chocolate_controller_protocol(self):
        subprocess.run(['node',str(ROOT/'tests/js/chocolate.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)
    def test_looper_engine(self):
        subprocess.run(['node',str(ROOT/'tests/js/looper.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_community_server(self):
        subprocess.run(['node',str(ROOT/'tests/js/community.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_tone3000_client(self):
        subprocess.run(['node',str(ROOT/'tests/js/tone3000.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_favorite_effects(self):
        subprocess.run(['node',str(ROOT/'tests/js/favorites.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_terror_six_slot_presets(self):
        subprocess.run(['node',str(ROOT/'tests/js/terror_six_slot.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_site_kept_for_use_without_internet(self):
        subprocess.run(['node',str(ROOT/'tests/js/offline.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_neck_fits_its_box_and_the_menu_opens(self):
        subprocess.run(['node',str(ROOT/'tests/js/fit.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_drum_lessons(self):
        subprocess.run(['node',str(ROOT/'tests/js/groove.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_interface_language_tables(self):
        subprocess.run(['node',str(ROOT/'tests/js/i18n.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_versioned_module_graph_and_storage_contract(self):
        subprocess.run(['node',str(ROOT/'tests/js/web_modules.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_live_reorder_and_save_preset(self):
        subprocess.run(['node',str(ROOT/'tests/js/live_order_save.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_color_pedals(self):
        subprocess.run(['node',str(ROOT/'tests/js/color_gear.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_stored_to_human_knob_units(self):
        subprocess.run(['node',str(ROOT/'tests/js/stored_units.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_demo_store_and_simulated_presets(self):
        subprocess.run(['node',str(ROOT/'tests/js/demo_store.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_live_undo_redo_history(self):
        subprocess.run(['node',str(ROOT/'tests/js/live_history.mjs')],cwd=ROOT,check=True,capture_output=True,text=True)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_continuous_live_knob_edits(self):
        subprocess.run(['node',str(ROOT/'tests/js/live_knob_queue.mjs')],cwd=ROOT,check=True,capture_output=True,text=True,timeout=20)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_app_pedal_failure_paths(self):
        subprocess.run(['node',str(ROOT/'tests/js/app_pedal_faults.mjs')],cwd=ROOT,check=True,capture_output=True,text=True,timeout=170)

    @unittest.skipUnless(shutil.which('node'),'Node.js needed')
    def test_harmony_melody_rhythm_and_study(self):
        for name in ('harmony','melody','improv','train','rhythm','study'):
            with self.subTest(name=name):
                subprocess.run(['node',str(ROOT/f'tests/js/{name}.mjs')],cwd=ROOT,check=True,capture_output=True,text=True,timeout=120)
